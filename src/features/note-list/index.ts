import { defineFeature, Feature } from '../../core/feature';
import { renderNamedFilters } from './filters-setting';
import type { Chips, NamedFilter, SortKey } from './notes';
import { NoteListView, VIEW_TYPE } from './view';

interface NoteListSettings {
	sort: SortKey;
	chips: Chips;
	/** Ids of the named filters that are on. */
	namedOn: string[];
	filters: NamedFilter[];
	/** List notes in your bookmarks first. */
	pinBookmarked: boolean;
	/** How an image in a note shows in its row. */
	images: 'thumbnail' | 'icon';
}

class NoteListFeature extends Feature<NoteListSettings> {
	onload() {
		this.addView(
			VIEW_TYPE,
			(leaf) =>
				new NoteListView(leaf, {
					settings: () => this.settings,
					save: () => void this.ctx.saveSettings(),
				}),
		);
		this.addRibbonIcon('notebook-text', 'Open note list', () => void this.reveal());
		this.addCommand({
			id: 'open-note-list',
			name: 'Open note list',
			callback: () => void this.reveal(),
		});
		this.addCommand({
			id: 'search-note-list',
			name: 'Search the note list',
			callback: () => void this.reveal().then((view) => view?.focusSearch()),
		});
	}

	onSettingsChange() {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
			if (leaf.view instanceof NoteListView) leaf.view.reload();
		}
	}

	/** Opens the list in the left sidebar, or focuses it if it is already open. */
	private async reveal(): Promise<NoteListView | null> {
		const { workspace } = this.app;
		const leaf =
			workspace.getLeavesOfType(VIEW_TYPE)[0] ?? workspace.getLeftLeaf(false);
		if (!leaf) return null;
		await leaf.setViewState({ type: VIEW_TYPE, active: true });
		await workspace.revealLeaf(leaf);
		workspace.setActiveLeaf(leaf, { focus: true });
		return leaf.view instanceof NoteListView ? leaf.view : null;
	}
}

export const noteListFeature = defineFeature<NoteListSettings>({
	id: 'note-list',
	category: 'Sidebar and views',
	name: 'Note list',
	description:
		'A sidebar list of your notes with a preview, tags and thumbnail for each, like Apple Notes or Bear.',
	defaultSettings: {
		sort: 'modified-desc',
		chips: { today: false, week: false, bookmarked: false, todo: false, hideDaily: false },
		namedOn: [],
		filters: [],
		pinBookmarked: true,
		images: 'thumbnail',
	},
	settings: [
		{
			type: 'group',
			heading: 'List',
			items: [
				{
					name: 'Pin bookmarked notes to the top',
					desc: 'Notes in your bookmarks are listed first, in the chosen order, and marked with a bookmark icon. They still have to match the search and the chips. Needs the Bookmarks core plugin.',
					control: { type: 'toggle', key: 'pinBookmarked' },
				},
				{
					name: 'Images',
					desc: 'How an image in a note shows in the list. A thumbnail shows the first image in the note. An attachment icon marks a note with any image or file, like a paperclip.',
					control: {
						type: 'dropdown',
						key: 'images',
						options: { thumbnail: 'Thumbnail', icon: 'Attachment icon' },
					},
				},
			],
		},
		{
			type: 'group',
			heading: 'Filters',
			items: [
				{
					name: 'Named filters',
					render: (setting, _group, api) => renderNamedFilters(setting, api),
				},
			],
		},
	],
	create: (ctx) => new NoteListFeature(ctx),
});
