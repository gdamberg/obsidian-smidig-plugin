import {
	type Editor,
	type MarkdownFileInfo,
	MarkdownView,
	type Menu,
	Notice,
	Platform,
	type TAbstractFile,
	TFile,
} from 'obsidian';
import { defineFeature, Feature } from '../../core/feature';
import { NoteLinkButtons } from '../../core/note-links/header-buttons';
import { propertyName as cleanName, withLink } from '../../core/note-links/property';
import { CreateNoteModal } from './create-note-modal';
import { renderDefaultFolder } from './folder-setting';
import { escapeHtml, markdownToHtml } from './markdown';
import { partsFromNote, partsFromSelection } from './note-parts';
import { accessMessage, createNote, openNote, readFolders } from './notes';

const DEFAULT_PROPERTY = 'apple-notes';
/** What Notes gives a note in its properties: its internal id. */
const ID_PREFIX = 'x-coredata://';
/** A Lucide icon name. */
const ICON = 'sticky-note';

interface AppleNotesSettings {
	/** Id of the folder new notes go to, or empty for the Notes default folder. */
	folder: string;
	/** Its name, so the setting can show it without reading Notes. */
	folderName: string;
	/** The note property that holds links to the Apple Notes made from the note. */
	property: string;
}

class AppleNotesFeature extends Feature<AppleNotesSettings> {
	private icons?: NoteLinkButtons;

	onload() {
		// Written for macOS only. Everything else leaves the feature idle.
		if (!Platform.isMacOS) return;

		this.addCommand({
			id: 'create-apple-note',
			name: 'Create Apple Note',
			checkCallback: (checking) => {
				const view = this.app.workspace.getActiveViewOfType(MarkdownView);
				const file = view?.file;
				if (!view || !file) return false;
				if (!checking) {
					// The selection only exists in the editor, not in reading view.
					const selection = view.getMode() === 'source' ? view.editor.getSelection() : '';
					this.openDialog(file, selection, async () => view.getViewData());
				}
				return true;
			},
		});
		this.registerEvent(
			this.app.workspace.on('editor-menu', (menu: Menu, editor: Editor, ctx: MarkdownFileInfo) => {
				const { file } = ctx;
				if (!file || !editor.getSelection().trim()) return;
				menu.addItem((item) =>
					item
						.setTitle('Create Apple Note')
						.setIcon(ICON)
						.setSection('smidig-apple-notes')
						.onClick(() => this.openDialog(file, editor.getSelection(), async () => '')),
				);
			}),
		);
		// A note in the file explorer, or in a note's More options menu.
		this.registerEvent(
			this.app.workspace.on('file-menu', (menu: Menu, file: TAbstractFile) => {
				if (!(file instanceof TFile) || file.extension !== 'md') return;
				menu.addItem((item) =>
					item
						.setTitle('Create Apple Note from note')
						.setIcon(ICON)
						.setSection('smidig-apple-notes')
						.onClick(() => this.openDialog(file, '', () => this.app.vault.cachedRead(file))),
				);
			}),
		);

		// An icon in the header of a note that has Apple Notes linked in its properties.
		const icons = new NoteLinkButtons(this.app, {
			property: () => this.property(),
			prefix: ID_PREFIX,
			icon: ICON,
			label: (count) => (count === 1 ? 'Open in Notes' : `Open a note in Notes (${count})`),
			itemLabel: (index) => `Open note ${index} in Notes`,
			open: (id) => void this.show(id),
		});
		this.register(() => icons.removeAll());
		this.icons = icons;
		const refreshIcons = () => icons.refresh();
		this.registerEvent(this.app.workspace.on('file-open', refreshIcons));
		this.registerEvent(this.app.workspace.on('active-leaf-change', refreshIcons));
		this.registerEvent(this.app.workspace.on('layout-change', refreshIcons));
		this.registerEvent(this.app.metadataCache.on('changed', refreshIcons));
		this.app.workspace.onLayoutReady(refreshIcons);
	}

	onSettingsChange() {
		this.icons?.refresh();
	}

	private property(): string {
		return cleanName(this.settings.property, DEFAULT_PROPERTY);
	}

	private async show(id: string): Promise<void> {
		const result = await openNote(id);
		if (result.ok) return;
		new Notice(
			result.reason === 'access'
				? accessMessage()
				: 'Could not open the note in Notes. It may have been moved or deleted.',
			8000,
		);
	}

	/**
	 * Opens the dialog for the selected text, or for the note as a whole when
	 * nothing is selected. `readContent` gives the text of the note.
	 */
	private openDialog(file: TFile, selection: string, readContent: () => Promise<string>): void {
		void (async () => {
			const parts =
				selection.trim() !== ''
					? partsFromSelection(selection)
					: partsFromNote(file.basename, await readContent());

			new CreateNoteModal(this.app, parts.title, this.settings.folder, {
				folders: async () => {
					const result = await readFolders();
					return result.ok ? result.folders : null;
				},
				submit: async (values) => {
					const result = await createNote({
						html: `<h1>${escapeHtml(values.title)}</h1>${markdownToHtml(parts.body)}`,
						folderId: values.folderId,
					});
					if (!result.ok) {
						return result.reason === 'access'
							? accessMessage()
							: `Could not create the note. ${result.detail ?? ''}`.trim();
					}
					new Notice(result.folder ? `Note created in ${result.folder}.` : 'Note created.');
					await this.linkFromNote(file, result.id);
					return null;
				},
			}).open();
		})();
	}

	/** Adds the note's id to the properties, so the note points to it. */
	private async linkFromNote(file: TFile, id: string): Promise<void> {
		if (!id) return;
		const property = this.property();
		try {
			await this.app.fileManager.processFrontMatter(file, (frontmatter: Record<string, unknown>) => {
				frontmatter[property] = withLink(frontmatter[property], id);
			});
		} catch (error) {
			console.error('Smidig: could not add the Apple Note link to the note', error);
			new Notice('The note was created, but its link could not be added to the properties.');
		}
	}
}

export const appleNotesFeature = defineFeature<AppleNotesSettings>({
	id: 'apple-notes',
	category: 'Note details',
	name: 'Apple Notes',
	description:
		'Send a note or selected text to Apple Notes, keeping its formatting. macOS only.',
	defaultSettings: { folder: '', folderName: '', property: DEFAULT_PROPERTY },
	settings: [
		{
			type: 'group',
			heading: 'Apple Notes',
			items: [
				{
					name: 'How it works',
					desc: 'Run Create Apple Note from the command palette or the right-click menu. With text selected, its first line becomes the title. Without a selection, the whole note is sent, without its properties. Headings, lists, emphasis, links and code keep their formatting. Images, PDFs and other embedded files are left out, and highlights become plain text. Tags arrive as plain text: in Notes, put the cursor after a tag and press Enter to turn it into a tag. The link goes one way only: Notes does not link back to Obsidian. The text goes into Apple Notes and may sync to iCloud. The first time, macOS asks to let Obsidian control Notes.',
					render: () => undefined,
				},
				{
					name: 'Default folder',
					desc: 'The folder the dialog starts with. You can pick another folder in the dialog. Select Load folders to choose.',
					render: (setting, _group, api) => renderDefaultFolder(setting.controlEl, api),
				},
				{
					name: 'Note property',
					desc: 'The note property that stores the id of each Apple Note made from the note. An icon in the note header opens them in Notes. Use letters, numbers, dashes and underscores. Adding it rewrites the note\'s properties, so their formatting may change.',
					control: { type: 'text', key: 'property', placeholder: DEFAULT_PROPERTY },
				},
			],
		},
	],
	create: (ctx) => new AppleNotesFeature(ctx),
});
