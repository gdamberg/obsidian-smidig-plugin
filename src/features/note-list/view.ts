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
	bookmarkedPaths,
	bookmarksPlugin,
	buildList,
	Chips,
	dailyNotesEnabled,
	ListState,
	NamedFilter,
	SortKey,
} from './notes';
import { hasAttachment, tagsOf, thumbnailOf } from './note-info';
import { timed } from '../../core/timing';
import { previewOf } from './preview';
import { samePaths, sameSet } from './same-list';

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
	pinBookmarked: boolean;
	images: 'thumbnail' | 'icon';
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
	private bookmarked = new Set<string>();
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
	/** Labels and states of the chips on screen, to skip drawing the same ones again. */
	private chipsKey = '';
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
			'Searches note names and paths, not note text. Also supports #tag, folder:name and is:todo. Start a term with - to exclude it.',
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
		this.scroller = root.createDiv({
			cls: `${CLS}-scroller`,
			attr: { tabindex: '0', role: 'listbox', 'aria-label': 'Notes' },
		});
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
			} else if (evt.key === 'ArrowDown' && this.files.length > 0) {
				evt.preventDefault();
				this.focusRow(this.startIndex());
			}
		});
		this.registerDomEvent(this.scroller, 'keydown', (evt) => this.onListKey(evt));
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
				// This fires in the middle of the click that activates the pane.
				// Rows and chips that are replaced now would swallow that click,
				// so leave them alone unless something really changed.
				if (leaf === this.leaf) this.reload(true);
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

	/**
	 * Draws the chips again and rebuilds the list, keeping the scroll position.
	 * With `keepIfSame`, rows stay as they are when the list did not change.
	 */
	reload(keepIfSame = false): void {
		const persisted = this.host.settings();
		const known = new Set(persisted.filters.map((f) => f.id));
		const kept = persisted.namedOn.filter((id) => known.has(id));
		if (kept.length !== persisted.namedOn.length) {
			persisted.namedOn = kept;
			this.host.save();
		}
		this.renderChips();
		this.rebuild(keepIfSame);
	}

	private get state(): ListState {
		const { sort, chips, namedOn, filters, pinBookmarked } = this.host.settings();
		return {
			sort,
			chips,
			namedOn,
			named: filters,
			search: this.search,
			pin: pinBookmarked,
		};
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

		const items: { label: string; on: boolean; toggle: () => void }[] = [];
		const add = (label: string, on: boolean, toggle: () => void) =>
			items.push({ label, on, toggle });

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
		// Chips replaced while the mouse is down would swallow the click.
		const key = JSON.stringify(items.map(({ label, on }) => [label, on]));
		if (key !== this.chipsKey) {
			this.chipsKey = key;
			this.chipsEl.empty();
			for (const { label, on, toggle } of items) {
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
			}
		}
		this.filterButton.toggleClass('is-on', anyChipOn(this.state, this.app));
	}

	/** With `keepIfSame`, does nothing to the rows when the list is unchanged. */
	private rebuild(keepIfSame = false): void {
		const bookmarked = bookmarkedPaths(this.app);
		const files = timed(
			'note list: build list',
			() => buildList(this.app, this.state, bookmarked),
			(found) =>
				`${found.length} of ${this.app.vault.getMarkdownFiles().length} notes`,
		);
		if (keepIfSame && samePaths(files, this.files) && sameSet(bookmarked, this.bookmarked)) {
			return;
		}

		// Rows are recreated, so remember which note had the focus.
		const focused = activeDocument.activeElement as HTMLElement | null;
		const focusedPath =
			focused && this.spacer.contains(focused) ? focused.dataset.path : undefined;
		this.bookmarked = bookmarked;
		this.files = files;
		this.filterButton.toggleClass('is-on', anyChipOn(this.state, this.app));
		this.spacer.setCssProps({
			'--smidig-notelist-total': `${this.files.length * ROW_HEIGHT}px`,
		});
		for (const row of this.rows.values()) row.remove();
		this.rows.clear();
		this.emptyEl.toggle(this.files.length === 0);
		timed('note list: draw rows', () => this.renderWindow());
		if (focusedPath) {
			const index = this.files.findIndex((f) => f.path === focusedPath);
			this.rows.get(index)?.focus({ preventScroll: true });
		}
		this.scheduleMidnight();
	}

	/** Where the arrow keys start: the open note's row, or the first one. */
	private startIndex(): number {
		const path = this.app.workspace.getActiveFile()?.path;
		return Math.max(0, this.files.findIndex((f) => f.path === path));
	}

	/** Scrolls a row into view if needed, draws it, and gives it the focus. */
	private focusRow(index: number): void {
		if (this.files.length === 0) return;
		const target = Math.min(Math.max(index, 0), this.files.length - 1);
		const top = target * ROW_HEIGHT;
		const { scrollTop, clientHeight } = this.scroller;
		if (top < scrollTop) this.scroller.scrollTop = top;
		else if (top + ROW_HEIGHT > scrollTop + clientHeight) {
			this.scroller.scrollTop = top + ROW_HEIGHT - clientHeight;
		}
		this.renderWindow();
		this.rows.get(target)?.focus({ preventScroll: true });
	}

	/** Up, down, page and home/end keys move between rows. */
	private onListKey(evt: KeyboardEvent): void {
		if (evt.altKey || evt.ctrlKey || evt.metaKey || evt.shiftKey) return;
		// Key events come from elements, never from the window or a text node.
		const row = (evt.target as HTMLElement | null)?.closest<HTMLElement>(`.${CLS}-row`);
		const current = row?.dataset.index ? Number(row.dataset.index) : -1;
		const page = Math.max(1, Math.floor(this.scroller.clientHeight / ROW_HEIGHT) - 1);
		let next: number;
		switch (evt.key) {
			case 'ArrowDown':
				next = current < 0 ? this.startIndex() : current + 1;
				break;
			case 'ArrowUp':
				next = current < 0 ? this.startIndex() : current - 1;
				break;
			case 'PageDown':
				next = current < 0 ? this.startIndex() : current + page;
				break;
			case 'PageUp':
				next = current < 0 ? this.startIndex() : current - page;
				break;
			case 'Home':
				next = 0;
				break;
			case 'End':
				next = this.files.length - 1;
				break;
			default:
				return;
		}
		evt.preventDefault();
		this.focusRow(next);
	}

	/** Puts the cursor in the search box, with the text selected. */
	focusSearch(): void {
		this.searchInput.focus();
		this.searchInput.select();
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
			attr: { tabindex: '-1', role: 'option' },
		});
		row.setCssProps({ '--smidig-notelist-y': `${index * ROW_HEIGHT}px` });
		row.toggleClass('is-active', this.app.workspace.getActiveFile() === file);
		row.dataset.path = file.path;
		row.dataset.index = String(index);
		row.ariaSelected = String(this.app.workspace.getActiveFile() === file);

		const text = row.createDiv({ cls: `${CLS}-text` });
		const titleRow = text.createDiv({ cls: `${CLS}-title-row` });
		titleRow.createDiv({ cls: `${CLS}-title`, text: file.basename });
		// A child of the row, not of the text, so it sits at the row's right
		// edge with or without a thumbnail.
		if (this.bookmarked.has(file.path)) {
			row.addClass('is-bookmarked');
			const mark = row.createSpan({
				cls: `${CLS}-bookmark`,
				attr: { 'aria-label': 'Bookmarked' },
			});
			setIcon(mark, 'bookmark');
		}
		const preview = text.createDiv({ cls: `${CLS}-preview` });
		const meta = text.createDiv({ cls: `${CLS}-meta` });
		const tags = tagsOf(this.app, file);
		// The line stays, so rows with and without tags are the same height.
		if (tags.length > 0) setIcon(meta.createSpan({ cls: `${CLS}-tag-icon` }), 'tag');
		meta.createSpan({ cls: `${CLS}-tags`, text: tags.join('  ') });
		const imagesAsThumbnail = this.host.settings().images === 'thumbnail';
		if (hasAttachment(this.app, file, !imagesAsThumbnail)) {
			setIcon(meta.createSpan({ cls: `${CLS}-clip` }), 'paperclip');
		}

		const thumb = imagesAsThumbnail ? thumbnailOf(this.app, file) : null;
		if (thumb) {
			row.addClass('has-thumb');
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
		row.addEventListener('contextmenu', (evt) => {
			evt.preventDefault();
			// Obsidian and other plugins fill the menu, as for a file in the
			// file explorer: open in a new tab, to the right or in a new window,
			// rename, move, bookmark, reveal in Finder, delete and so on.
			const menu = new Menu();
			this.app.workspace.trigger('file-menu', menu, file, VIEW_TYPE, this.leaf);
			menu.showAtMouseEvent(evt);
		});
		row.addEventListener('keydown', (evt) => {
			if (evt.key === 'Enter') open(evt);
		});
		return row;
	}

	private async loadPreview(file: TFile): Promise<string> {
		const cached = this.previews.get(file.path);
		if (cached && cached.mtime === file.stat.mtime) return cached.text;
		const content = await this.app.vault.cachedRead(file);
		const text = timed('note list: build preview', () => previewOf(content));
		this.previews.set(file.path, { mtime: file.stat.mtime, text });
		return text;
	}

	private markActive(): void {
		const path = this.app.workspace.getActiveFile()?.path;
		for (const row of this.rows.values()) {
			const active = row.dataset.path === path;
			row.toggleClass('is-active', active);
			row.ariaSelected = String(active);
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
