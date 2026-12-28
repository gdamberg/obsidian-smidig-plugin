import {
	debounce,
	ItemView,
	Keymap,
	Menu,
	moment,
	setIcon,
	setTooltip,
	TFile,
	WorkspaceLeaf,
} from 'obsidian';
import {
	anyChipOn,
	bookmarksPlugin,
	buildList,
	Chips,
	dailyNotesEnabled,
	ListState,
	NamedFilter,
	SortKey,
} from './notes';
import { hasAttachment, tagsOf, thumbnailOf } from './note-info';
import { previewOf } from './preview';

export const VIEW_TYPE = 'smidig-note-list';
const CLS = 'smidig-notelist';
const ROW_HEIGHT = 84;
const OVERSCAN = 6;

/** The parts of the list the user's choices decide. They are saved. */
export interface PersistedState {
	sort: SortKey;
	chips: Chips;
	namedOn: string[];
	filters: NamedFilter[];
}

export interface NoteListHost {
	/** The live settings object. Read it at use time. */
	settings(): PersistedState;
	save(): void;
}

const SORTS: { key: SortKey; label: string }[] = [
	{ key: 'modified-desc', label: 'Modified, newest first' },
	{ key: 'modified-asc', label: 'Modified, oldest first' },
	{ key: 'created-desc', label: 'Created, newest first' },
	{ key: 'created-asc', label: 'Created, oldest first' },
	{ key: 'title-asc', label: 'Title, A to Z' },
	{ key: 'title-desc', label: 'Title, Z to A' },
];

export class NoteListView extends ItemView {
	private search = '';
	private files: TFile[] = [];
	private readonly rows = new Map<number, HTMLElement>();
	private readonly previews = new Map<string, { mtime: number; text: string }>();
	private searchWrap!: HTMLElement;
	private searchInput!: HTMLInputElement;
	private clearButton!: HTMLElement;
	private filterButton!: HTMLElement;
	private chipsEl!: HTMLElement;
	private scroller!: HTMLElement;
	private spacer!: HTMLElement;
	private emptyEl!: HTMLElement;
	private midnight: number | null = null;
	private readonly refresh = debounce(() => this.rebuild(), 300, true);

	constructor(
		leaf: WorkspaceLeaf,
		private readonly host: NoteListHost,
	) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE;
	}

	getDisplayText(): string {
		return 'Note list';
	}

	getIcon(): string {
		return 'notebook-text';
	}

	onOpen(): Promise<void> {
		const root = this.contentEl;
		root.addClass(CLS);
		root.setCssProps({ '--smidig-notelist-row': `${ROW_HEIGHT}px` });

		const bar = root.createDiv({ cls: `${CLS}-bar` });
		this.searchWrap = bar.createDiv({ cls: `${CLS}-search` });
		this.searchInput = this.searchWrap.createEl('input', {
			type: 'search',
			placeholder: 'Search',
			attr: { 'aria-label': 'Search notes', spellcheck: 'false' },
		});
		setTooltip(
			this.searchInput,
			'Searches note names and paths, not note text. Also #tag, folder:name, is:todo. Prefix - to exclude.',
			{ delay: 300 },
		);
		this.clearButton = this.searchWrap.createDiv({
			cls: `${CLS}-clear clickable-icon`,
			attr: { 'aria-label': 'Clear search' },
		});
		setIcon(this.clearButton, 'x');
		this.filterButton = bar.createDiv({
			cls: 'clickable-icon',
			attr: { 'aria-label': 'Filters' },
		});
		setIcon(this.filterButton, 'list-filter');
		const sortButton = bar.createDiv({
			cls: 'clickable-icon',
			attr: { 'aria-label': 'Sort' },
		});
		setIcon(sortButton, 'arrow-up-down');
		this.chipsEl = root.createDiv({ cls: `${CLS}-chips` });
		this.chipsEl.hide();
		this.scroller = root.createDiv({ cls: `${CLS}-scroller` });
		this.spacer = this.scroller.createDiv({ cls: `${CLS}-spacer` });
		this.emptyEl = root.createDiv({ cls: `${CLS}-empty`, text: 'No notes.' });
		this.emptyEl.hide();

		this.registerDomEvent(this.searchInput, 'input', () => {
			this.search = this.searchInput.value;
			this.onSearchChange();
		});
		this.registerDomEvent(this.searchInput, 'keydown', (evt) => {
			if (evt.key === 'Escape' && this.search) {
				evt.preventDefault();
				this.clearSearch();
			}
		});
		this.registerDomEvent(this.clearButton, 'click', () => {
			this.clearSearch();
			this.searchInput.focus();
		});
		this.registerDomEvent(this.filterButton, 'click', () => {
			this.chipsEl.toggle(!this.chipsEl.isShown());
		});
		this.registerDomEvent(sortButton, 'click', (evt) => this.showSortMenu(evt));
		this.registerDomEvent(this.scroller, 'scroll', () => this.renderWindow());

		const { vault, metadataCache, workspace } = this.app;
		this.registerEvent(vault.on('create', this.refresh));
		this.registerEvent(vault.on('delete', this.refresh));
		this.registerEvent(vault.on('rename', this.refresh));
		this.registerEvent(metadataCache.on('changed', this.refresh));
		this.registerEvent(metadataCache.on('resolved', this.refresh));
		this.registerEvent(workspace.on('file-open', () => this.markActive()));
		// Obsidian sends no event when excluded files, Daily notes or
		// Bookmarks change, so look again whenever this pane becomes active.
		this.registerEvent(
			workspace.on('active-leaf-change', (leaf) => {
				if (leaf === this.leaf) this.reload();
			}),
		);
		const bookmarks = bookmarksPlugin(this.app);
		if (bookmarks?.on) this.registerEvent(bookmarks.on('changed', this.refresh));
		this.register(() => this.clearMidnight());
		const resize = new ResizeObserver(() => this.renderWindow());
		resize.observe(this.scroller);
		this.register(() => resize.disconnect());

		this.reload();
		return Promise.resolve();
	}

	/** Draws the chips again and rebuilds the list, keeping the scroll position. */
	reload(): void {
		const persisted = this.host.settings();
		const known = new Set(persisted.filters.map((f) => f.id));
		const kept = persisted.namedOn.filter((id) => known.has(id));
		if (kept.length !== persisted.namedOn.length) {
			persisted.namedOn = kept;
			this.host.save();
		}
		this.renderChips();
		this.rebuild();
	}

	private get state(): ListState {
		const { sort, chips, namedOn, filters } = this.host.settings();
		return { sort, chips, namedOn, named: filters, search: this.search };
	}

	private onSearchChange(): void {
		this.searchWrap.toggleClass('has-text', this.search.length > 0);
		this.clearButton.toggle(this.search.length > 0);
		this.rebuild();
	}

	private clearSearch(): void {
		this.search = '';
		this.searchInput.value = '';
		this.onSearchChange();
	}

	private showSortMenu(evt: MouseEvent): void {
		const menu = new Menu();
		const current = this.host.settings().sort;
		for (const { key, label } of SORTS) {
			menu.addItem((item) =>
				item
					.setTitle(label)
					.setChecked(key === current)
					.onClick(() => {
						this.host.settings().sort = key;
						this.host.save();
						this.rebuild();
					}),
			);
		}
		menu.showAtMouseEvent(evt);
	}

	private renderChips(): void {
		const persisted = this.host.settings();
		const { chips } = persisted;
		this.chipsEl.empty();

		const add = (label: string, on: boolean, toggle: () => void) => {
			const chip = this.chipsEl.createEl('button', {
				cls: `${CLS}-chip`,
				text: label,
				attr: { 'aria-pressed': String(on) },
			});
			chip.toggleClass('is-on', on);
			chip.addEventListener('click', () => {
				toggle();
				this.host.save();
				this.renderChips();
				this.rebuild();
			});
		};

		add('Today', chips.today, () => {
			chips.today = !chips.today;
			if (chips.today) chips.week = false;
		});
		add('This week', chips.week, () => {
			chips.week = !chips.week;
			if (chips.week) chips.today = false;
		});
		if (bookmarksPlugin(this.app)) {
			add('Bookmarked', chips.bookmarked, () => (chips.bookmarked = !chips.bookmarked));
		}
		add('To do', chips.todo, () => (chips.todo = !chips.todo));
		if (dailyNotesEnabled(this.app)) {
			add('Hide daily notes', chips.hideDaily, () => (chips.hideDaily = !chips.hideDaily));
		}
		for (const filter of persisted.filters) {
			if (!filter.name.trim()) continue;
			const on = persisted.namedOn.includes(filter.id);
			add(filter.name, on, () => {
				persisted.namedOn = on
					? persisted.namedOn.filter((id) => id !== filter.id)
					: [...persisted.namedOn, filter.id];
			});
		}
		this.filterButton.toggleClass('is-on', anyChipOn(this.state, this.app));
	}

	private rebuild(): void {
		this.files = buildList(this.app, this.state);
		this.filterButton.toggleClass('is-on', anyChipOn(this.state, this.app));
		this.spacer.setCssProps({
			'--smidig-notelist-total': `${this.files.length * ROW_HEIGHT}px`,
		});
		for (const row of this.rows.values()) row.remove();
		this.rows.clear();
		this.emptyEl.toggle(this.files.length === 0);
		this.renderWindow();
		this.scheduleMidnight();
	}

	/** Creates the rows in view, and drops those that scrolled away. */
	private renderWindow(): void {
		const height = Math.max(this.scroller.clientHeight, 600);
		const first = Math.max(0, Math.floor(this.scroller.scrollTop / ROW_HEIGHT) - OVERSCAN);
		const last = Math.min(
			this.files.length,
			Math.ceil((this.scroller.scrollTop + height) / ROW_HEIGHT) + OVERSCAN,
		);
		for (const [index, row] of this.rows) {
			if (index >= first && index < last) continue;
			row.remove();
			this.rows.delete(index);
		}
		for (let i = first; i < last; i++) {
			const file = this.files[i];
			if (!file || this.rows.has(i)) continue;
			this.rows.set(i, this.createRow(file, i));
		}
	}

	private createRow(file: TFile, index: number): HTMLElement {
		const row = this.spacer.createDiv({
			cls: `${CLS}-row`,
			attr: { tabindex: '0', role: 'button' },
		});
		row.setCssProps({ '--smidig-notelist-y': `${index * ROW_HEIGHT}px` });
		row.toggleClass('is-active', this.app.workspace.getActiveFile() === file);
		row.dataset.path = file.path;

		const text = row.createDiv({ cls: `${CLS}-text` });
		text.createDiv({ cls: `${CLS}-title`, text: file.basename });
		const preview = text.createDiv({ cls: `${CLS}-preview` });
		const meta = text.createDiv({ cls: `${CLS}-meta` });
		const tags = tagsOf(this.app, file);
		// The line stays, so rows with and without tags are the same height.
		if (tags.length > 0) setIcon(meta.createSpan({ cls: `${CLS}-tag-icon` }), 'tag');
		meta.createSpan({ cls: `${CLS}-tags`, text: tags.join('  ') });
		if (hasAttachment(this.app, file)) {
			setIcon(meta.createSpan({ cls: `${CLS}-clip` }), 'paperclip');
		}

		const thumb = thumbnailOf(this.app, file);
		if (thumb) {
			row.createEl('img', {
				cls: `${CLS}-thumb`,
				attr: { src: this.app.vault.getResourcePath(thumb), alt: '', loading: 'lazy' },
			});
		}

		void this.loadPreview(file).then((value) => {
			if (row.isConnected) preview.setText(value);
		});
		const open = (evt: MouseEvent | KeyboardEvent) =>
			void this.app.workspace.getLeaf(Keymap.isModEvent(evt)).openFile(file);
		row.addEventListener('click', open);
		row.addEventListener('keydown', (evt) => {
			if (evt.key === 'Enter') open(evt);
		});
		return row;
	}

	private async loadPreview(file: TFile): Promise<string> {
		const cached = this.previews.get(file.path);
		if (cached && cached.mtime === file.stat.mtime) return cached.text;
		const text = previewOf(await this.app.vault.cachedRead(file));
		this.previews.set(file.path, { mtime: file.stat.mtime, text });
		return text;
	}

	private markActive(): void {
		const path = this.app.workspace.getActiveFile()?.path;
		for (const row of this.rows.values()) {
			row.toggleClass('is-active', row.dataset.path === path);
		}
	}

	/** While Today or This week is on, rebuild just after each midnight. */
	private scheduleMidnight(): void {
		this.clearMidnight();
		const { chips } = this.host.settings();
		if (!chips.today && !chips.week) return;
		const next = moment().add(1, 'day').startOf('day').valueOf() + 1000;
		this.midnight = window.setTimeout(() => this.rebuild(), next - Date.now());
	}

	private clearMidnight(): void {
		if (this.midnight !== null) window.clearTimeout(this.midnight);
		this.midnight = null;
	}
}
