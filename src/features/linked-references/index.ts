import { Component, debounce, MarkdownView, Notice, TFile } from 'obsidian';
import { defineFeature, Feature } from '../../core/feature';
import { timed, timedAsync } from '../../core/timing';
import { collectReferences, SortOrder } from './references';
import { renderReferences } from './render';

/** What is currently shown at the bottom of one open note. */
interface Shown {
	file: TFile;
	signature: string;
	el: HTMLElement;
	owner: Component;
	/** Puts the block back when Obsidian rebuilds the note without telling us. */
	observer: MutationObserver;
}

/**
 * Whether Obsidian's own "Backlinks in document" is on. It would show a
 * second backlinks block at the bottom of every note. The option lives on a
 * core plugin, which has no public API.
 */
function builtInBacklinksInDocument(app: unknown): boolean {
	const internal = (
		app as {
			internalPlugins?: {
				getEnabledPluginById?(id: string): {
					options?: { backlinkInDocument?: boolean };
				} | null;
			};
		}
	).internalPlugins;
	return (
		internal?.getEnabledPluginById?.('backlink')?.options?.backlinkInDocument ===
		true
	);
}

interface LinkedReferencesSettings {
	sort: SortOrder;
}

class LinkedReferencesFeature extends Feature<LinkedReferencesSettings> {
	private readonly shown = new Map<MarkdownView, Shown>();
	/** Bumped on every update of a view, so a slow one can tell it is out of date. */
	private readonly runs = new WeakMap<MarkdownView, number>();
	/** Sections the user closed in each open note. Not saved. */
	private readonly collapsed = new WeakMap<
		MarkdownView,
		{ file: TFile; keys: Set<string> }
	>();
	private readonly requestRefresh = debounce(() => void this.refresh(), 300, true);
	private warned = false;
	/** Set when the feature is switched off, so a slow update doesn't add a block afterwards. */
	private stopped = false;

	onload() {
		this.register(() => {
			this.stopped = true;
			this.clearAll();
		});

		const refresh = this.requestRefresh;
		this.register(() => refresh.cancel());
		this.registerEvent(this.app.workspace.on('file-open', refresh));
		this.registerEvent(this.app.workspace.on('active-leaf-change', refresh));
		this.registerEvent(this.app.workspace.on('layout-change', refresh));
		this.registerEvent(this.app.metadataCache.on('resolved', refresh));
		this.app.workspace.onLayoutReady(refresh);
	}

	onSettingsChange() {
		this.requestRefresh();
	}

	private async refresh(): Promise<void> {
		if (builtInBacklinksInDocument(this.app)) {
			this.clearAll();
			if (!this.warned) {
				this.warned = true;
				new Notice(
					'Linked references is inactive: turn off "Backlinks in document" in the core Backlinks plugin first.',
				);
			}
			return;
		}
		this.warned = false;

		const open = new Set<MarkdownView>();
		for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
			if (leaf.view instanceof MarkdownView) open.add(leaf.view);
		}
		for (const view of [...this.shown.keys()]) {
			if (!open.has(view)) this.remove(view);
		}
		await Promise.all([...open].map((view) => this.update(view)));
	}

	private async update(view: MarkdownView): Promise<void> {
		const run = (this.runs.get(view) ?? 0) + 1;
		this.runs.set(view, run);

		const file = view.file;
		const parent = file && !this.isSourceMode(view) ? this.parentFor(view) : null;
		if (!file || !parent) {
			this.remove(view);
			return;
		}

		const refs = await timedAsync(
			'linked references: collect',
			() => collectReferences(this.app, file, this.settings.sort),
			(found) => `${found.length} notes link here`,
		);
		// The view moved on while we were reading files.
		if (this.stopped || this.runs.get(view) !== run || view.file !== file) return;
		if (refs.length === 0) {
			this.remove(view);
			return;
		}

		const signature = JSON.stringify(
			refs.map((r) => [r.source.path, r.blocks]),
		);
		const current = this.shown.get(view);
		if (current && current.file === file && current.signature === signature) {
			this.reattach(view);
			return;
		}

		this.remove(view);
		const owner = new Component();
		this.addChild(owner);
		let state = this.collapsed.get(view);
		if (state?.file !== file) {
			state = { file, keys: new Set() };
			this.collapsed.set(view, state);
		}
		const keys = state.keys;
		const el = timed('linked references: draw', () =>
			renderReferences(this.app, owner, refs, keys),
		);
		const observer = new MutationObserver(() => this.reattach(view));
		this.shown.set(view, { file, signature, el, owner, observer });
		this.reattach(view);
	}

	/** Makes sure the block is the last thing in the view's current note container. */
	private reattach(view: MarkdownView): void {
		const shown = this.shown.get(view);
		const parent = this.parentFor(view);
		if (!shown || !parent) return;
		if (shown.el.parentElement !== parent || parent.lastElementChild !== shown.el) {
			parent.appendChild(shown.el);
		}
		// Watch the container, and its parent in case the container is replaced.
		shown.observer.disconnect();
		shown.observer.observe(parent, { childList: true });
		if (parent.parentElement) {
			shown.observer.observe(parent.parentElement, { childList: true });
		}
	}

	private remove(view: MarkdownView): void {
		const shown = this.shown.get(view);
		if (!shown) return;
		shown.observer.disconnect();
		shown.el.remove();
		this.removeChild(shown.owner);
		this.shown.delete(view);
	}

	private clearAll(): void {
		for (const view of [...this.shown.keys()]) this.remove(view);
	}

	/**
	 * Source mode is the raw editor, as opposed to live preview. Both report
	 * mode "source"; the view state tells them apart.
	 */
	private isSourceMode(view: MarkdownView): boolean {
		return view.getMode() === 'source' && view.getState().source === true;
	}

	/** The sizer element of the view's current mode, which holds the note. */
	private parentFor(view: MarkdownView): HTMLElement | null {
		const selector =
			view.getMode() === 'source' ? '.cm-sizer' : '.markdown-preview-sizer';
		return view.contentEl.querySelector<HTMLElement>(selector);
	}
}

export const linkedReferencesFeature = defineFeature<LinkedReferencesSettings>({
	id: 'linked-references',
	category: 'Note details',
	name: 'Linked references',
	description:
		'Shows backlinks at the bottom of each note, with the paragraph around each link. Replaces "Backlinks in document", so turn that off first.',
	defaultSettings: { sort: 'modified-newest' },
	settings: [
		{
			name: 'Sort notes by',
			desc: 'The order of the notes that link to the open note. Blocks inside a note keep the order they have in that note.',
			control: {
				type: 'dropdown',
				key: 'sort',
				options: {
					'modified-newest': 'Last modified (newest first)',
					'modified-oldest': 'Last modified (oldest first)',
					'name-az': 'Name (A to Z)',
					'name-za': 'Name (Z to A)',
				},
			},
		},
	],
	create: (ctx) => new LinkedReferencesFeature(ctx),
});
