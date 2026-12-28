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
	}

	onSettingsChange() {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
			if (leaf.view instanceof NoteListView) leaf.view.reload();
		}
	}

	/** Opens the list in the left sidebar, or focuses it if it is already open. */
	private async reveal(): Promise<void> {
		const { workspace } = this.app;
		const leaf =
			workspace.getLeavesOfType(VIEW_TYPE)[0] ?? workspace.getLeftLeaf(false);
		if (!leaf) return;
		await leaf.setViewState({ type: VIEW_TYPE, active: true });
		await workspace.revealLeaf(leaf);
		workspace.setActiveLeaf(leaf, { focus: true });
	}
}

export const noteListFeature = defineFeature<NoteListSettings>({
	id: 'note-list',
	name: 'Note list',
	description:
		'A sidebar list of your notes with a preview, tags and thumbnail for each, like Apple Notes or Bear.',
	defaultSettings: {
		sort: 'modified-desc',
		chips: { today: false, week: false, bookmarked: false, todo: false, hideDaily: false },
		namedOn: [],
		filters: [],
	},
	settings: [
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
