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
import { createReminder, readReminderLists } from '../../core/eventkit/eventkit';
import { reminderLink } from '../../core/eventkit/reminder';
import { defineFeature, Feature } from '../../core/feature';
import { CreateReminderModal } from './create-reminder-modal';
import { dueParts } from './due';
import { renderDefaultList } from './list-setting';
import type { NoteLinkButtons } from '../../core/note-links/header-buttons';
import { reminderButtons } from './reminder-button';
import { noteLink, notesWithSource, splitSelection } from './reminder-draft';
import { DEFAULT_PROPERTY, propertyName, withReminderLink } from './reminder-property';

interface RemindersSettings {
	/** How the dialog takes a due date. It remembers the last choice. */
	dateInput: 'text' | 'picker';
	/** Id of the list new reminders start in, or empty for the Reminders default list. */
	list: string;
	/** The note property that holds links to reminders made from the note. */
	property: string;
}

class RemindersFeature extends Feature<RemindersSettings> {
	private icons?: NoteLinkButtons;

	onload() {
		// Written for macOS only. Everything else leaves the feature idle.
		if (!Platform.isMacOS) return;

		this.addCommand({
			id: 'create-reminder',
			name: 'Create reminder',
			checkCallback: (checking) => {
				const view = this.app.workspace.getActiveViewOfType(MarkdownView);
				if (!view?.file) return false;
				if (!checking) {
					// The selection only exists in the editor, not in reading view.
					const selection = view.getMode() === 'source' ? view.editor.getSelection() : '';
					this.openDialog(view.file, selection);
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
						.setTitle('Create reminder')
						.setIcon('list-plus')
						.setSection('smidig-reminder')
						.onClick(() => this.openDialog(file, editor.getSelection())),
				);
			}),
		);
		// A note in the file explorer, or in a note's More options menu.
		this.registerEvent(
			this.app.workspace.on('file-menu', (menu: Menu, file: TAbstractFile) => {
				if (!(file instanceof TFile) || file.extension !== 'md') return;
				menu.addItem((item) =>
					item
						.setTitle('Create reminder from note')
						.setIcon('list-plus')
						.setSection('smidig-reminder')
						.onClick(() => this.openDialog(file, '')),
				);
			}),
		);

		// An icon in the header of a note that has reminders linked in its properties.
		const icons = reminderButtons(this.app, () => propertyName(this.settings.property));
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

	/**
	 * Opens the dialog for the selected text, or for the note as a whole when
	 * nothing is selected. The reminder gets a link back to the note, which
	 * holds the vault name and the note's path.
	 */
	private openDialog(file: TFile, selection: string): void {
		const { title, notes } = selection.trim() !== ''
			? splitSelection(selection)
			: { title: file.basename, notes: '' };

		new CreateReminderModal(
			this.app,
			title,
			{ dateInput: this.settings.dateInput, list: this.settings.list },
			{
				lists: async () => {
					const result = await readReminderLists();
					return result.ok ? result.calendars : null;
				},
				rememberDateInput: (mode) => {
					this.settings.dateInput = mode;
					void this.ctx.saveSettings();
				},
				submit: async (values) => {
					// Built now, so a note moved while the dialog was open still links right.
					const url = noteLink(this.app.vault.getName(), file.path);
					const result = await createReminder({
						title: values.title,
						// The link is in the notes too: Reminders can hide the link field.
						notes: notesWithSource(notes, file.basename, url),
						url,
						listId: values.listId,
						due: values.due ? dueParts(values.due) : null,
					});
					if (result.ok) {
						new Notice(result.list ? `Reminder created in ${result.list}.` : 'Reminder created.');
						await this.linkFromNote(file, result.id);
						return null;
					}
					return result.reason === 'access'
						? 'Obsidian is not allowed to use your reminders. Allow it in System Settings → Privacy & Security → Reminders.'
						: `Could not create the reminder. ${result.detail ?? ''}`.trim();
				},
			},
		).open();
	}

	/** Adds the reminder's link to the note's properties, so the note points back to it. */
	private async linkFromNote(file: TFile, id: string): Promise<void> {
		if (!id) return;
		const property = propertyName(this.settings.property);
		try {
			await this.app.fileManager.processFrontMatter(file, (frontmatter: Record<string, unknown>) => {
				frontmatter[property] = withReminderLink(frontmatter[property], reminderLink(id));
			});
		} catch (error) {
			console.error('Smidig: could not add the reminder link to the note', error);
			new Notice('The reminder was created, but its link could not be added to the note.');
		}
	}
}

export const remindersFeature = defineFeature<RemindersSettings>({
	id: 'reminders',
	category: 'Note details',
	name: 'Reminders',
	description:
		'Create a reminder in Apple Reminders from a note or selected text, with a link back to the note. macOS only.',
	defaultSettings: { dateInput: 'text', list: '', property: DEFAULT_PROPERTY },
	settings: [
		{
			type: 'group',
			heading: 'Reminders',
			items: [
				{
					name: 'How it works',
					desc: 'Run Create reminder from the command palette or the right-click menu. With text selected, its first line becomes the title. Without a selection, the note title is used, and the note\'s menu in the file explorer or More options offers it too. The reminder links back to the note, in its link field and in its notes. That link holds your vault name and the note path, and Reminders may sync it to iCloud. The link to each reminder is also saved in the note\'s properties.',
					render: () => undefined,
				},
				{
					name: 'Default list',
					desc: 'The list the dialog starts with. You can pick another list in the dialog.',
					render: (setting, _group, api) => renderDefaultList(setting.controlEl, api),
				},
				{
					name: 'Reminder property',
					desc: 'The note property that stores a link to each reminder made from the note. An icon in the note header opens them. Use letters, numbers, dashes and underscores. Adding the link rewrites the note\'s properties, so their formatting may change.',
					control: { type: 'text', key: 'property', placeholder: DEFAULT_PROPERTY },
				},
			],
		},
	],
	create: (ctx) => new RemindersFeature(ctx),
});
