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
import { AddSettings, addEvent } from './add-events';
import {
	renderCalendarChoice,
	renderDefaultReminderList,
	renderReminderListChoice,
} from './calendar-choice';
import { CreateReminderModal } from './create-reminder-modal';
import { createReminder, readReminderLists, requestRemindersAccess } from '../../core/eventkit/eventkit';
import { dueParts } from './due';
import { ReminderButtons } from './reminder-button';
import { DEFAULT_PROPERTY, propertyName, withReminderLink } from './reminder-property';
import { reminderLink } from '../../core/eventkit/reminder';
import { noteLink, notesWithSource, splitSelection } from './reminder-draft';
import { renderTemplateSetting } from './template-setting';
import type { FirstDay } from './month';
import { CalendarView, VIEW_TYPE } from './view';

interface CalendarSettings extends AddSettings {
	firstDay: FirstDay;
	showWeekNumbers: boolean;
	/** Ids of calendars switched off. New calendars are on. */
	hiddenCalendars: string[];
	/** Show the day's reminders below its events. */
	showReminders: boolean;
	/** Ids of reminder lists switched off. New lists are on. */
	hiddenReminderLists: string[];
	/** On today, also show unfinished reminders from earlier days. */
	showOverdueReminders: boolean;
	showCompletedReminders: boolean;
	/** How the Create reminder dialog takes a due date. It remembers the last choice. */
	reminderDateInput: 'text' | 'picker';
	/** Id of the list new reminders start in, or empty for the Reminders default list. */
	reminderList: string;
	/** The note property that holds links to reminders made from the note. */
	reminderProperty: string;
}

class CalendarFeature extends Feature<CalendarSettings> {
	/** To notice the moment Show reminders is switched on. */
	private remindersWereOn = false;
	private icons?: ReminderButtons;

	onload() {
		this.remindersWereOn = this.settings.showReminders;
		// Written for macOS only. Everything else leaves the feature idle.
		if (!Platform.isMacOS) return;

		this.addView(
			VIEW_TYPE,
			(leaf) => new CalendarView(leaf, {
					firstDay: () => this.settings.firstDay,
					showWeekNumbers: () => this.settings.showWeekNumbers,
					hiddenCalendars: () => this.settings.hiddenCalendars,
					showReminders: () => this.settings.showReminders,
					hiddenReminderLists: () => this.settings.hiddenReminderLists,
					showOverdueReminders: () => this.settings.showOverdueReminders,
					showCompletedReminders: () => this.settings.showCompletedReminders,
					addEvent: (event, day) =>
						addEvent(this.app, this.settings, event, day),
				}),
		);
		this.addCommand({
			id: 'create-reminder',
			name: 'Create reminder',
			checkCallback: (checking) => {
				const view = this.app.workspace.getActiveViewOfType(MarkdownView);
				if (!view?.file) return false;
				if (!checking) {
					// The selection only exists in the editor, not in reading view.
					const selection = view.getMode() === 'source' ? view.editor.getSelection() : '';
					this.openReminderDialog(view.file, selection);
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
						.onClick(() => this.openReminderDialog(file, editor.getSelection())),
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
						.onClick(() => this.openReminderDialog(file, '')),
				);
			}),
		);
		// An icon in the header of a note that has reminders linked in its properties.
		const icons = new ReminderButtons(this.app, () => propertyName(this.settings.reminderProperty));
		this.register(() => icons.removeAll());
		this.icons = icons;
		const refreshIcons = () => icons.refresh();
		this.registerEvent(this.app.workspace.on('file-open', refreshIcons));
		this.registerEvent(this.app.workspace.on('active-leaf-change', refreshIcons));
		this.registerEvent(this.app.workspace.on('layout-change', refreshIcons));
		this.registerEvent(this.app.metadataCache.on('changed', refreshIcons));
		this.app.workspace.onLayoutReady(refreshIcons);

		this.addRibbonIcon('calendar-days', 'Open calendar', () => void this.reveal());
		this.addCommand({
			id: 'open-calendar',
			name: 'Open calendar',
			callback: () => void this.reveal(),
		});
	}

	onSettingsChange() {
		this.icons?.refresh();
		if (Platform.isMacOS && this.settings.showReminders && !this.remindersWereOn) {
			void this.askForReminders();
		}
		this.remindersWereOn = this.settings.showReminders;
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
			if (leaf.view instanceof CalendarView) leaf.view.refresh();
		}
	}

	/**
	 * Opens the dialog for the selected text, or for the note as a whole when
	 * nothing is selected. The reminder gets a link back to the note, which
	 * holds the vault name and the note's path.
	 */
	private openReminderDialog(file: TFile, selection: string): void {
		const { title, notes } = selection.trim() !== ''
			? splitSelection(selection)
			: { title: file.basename, notes: '' };

		new CreateReminderModal(
			this.app,
			title,
			{ dateInput: this.settings.reminderDateInput, list: this.settings.reminderList },
			{
				lists: async () => {
					const result = await readReminderLists();
					return result.ok ? result.calendars : null;
				},
				rememberDateInput: (mode) => {
					this.settings.reminderDateInput = mode;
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
		const property = propertyName(this.settings.reminderProperty);
		try {
			await this.app.fileManager.processFrontMatter(file, (frontmatter: Record<string, unknown>) => {
				frontmatter[property] = withReminderLink(frontmatter[property], reminderLink(id));
			});
		} catch (error) {
			console.error('Smidig: could not add the reminder link to the note', error);
			new Notice('The reminder was created, but its link could not be added to the note.');
		}
	}

	/** Asks macOS at once, so the answer doesn't wait for the calendar to be opened. */
	private async askForReminders(): Promise<void> {
		const result = await requestRemindersAccess();
		if (result === 'allowed') {
			new Notice('Obsidian may read your reminders.');
			this.refreshViews();
		} else if (result === 'denied') {
			new Notice(
				'Obsidian is not allowed to read your reminders. Allow it in System Settings → Privacy & Security → Reminders.',
				10000,
			);
		} else {
			new Notice('Could not ask for access to your reminders.');
		}
	}

	private refreshViews(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
			if (leaf.view instanceof CalendarView) leaf.view.refresh();
		}
	}

	private async reveal(): Promise<void> {
		const { workspace } = this.app;
		const leaf =
			workspace.getLeavesOfType(VIEW_TYPE)[0] ?? workspace.getLeftLeaf(false);
		if (!leaf) return;
		await leaf.setViewState({ type: VIEW_TYPE, active: true });
		await workspace.revealLeaf(leaf);
	}
}

export const calendarViewFeature = defineFeature<CalendarSettings>({
	id: 'calendar-view',
	category: 'Sidebar and views',
	name: 'Calendar view',
	description:
		'A month calendar in the sidebar that opens and creates your daily notes. macOS only.',
	defaultSettings: {
		firstDay: 'locale',
		showWeekNumbers: false,
		hiddenCalendars: [],
		showReminders: false,
		hiddenReminderLists: [],
		showOverdueReminders: true,
		showCompletedReminders: false,
		reminderDateInput: 'text',
		reminderList: '',
		reminderProperty: DEFAULT_PROPERTY,
		sectionHeading: 'Meetings',
		headingLevel: '2',
		order: 'time',
		skipExisting: true,
		attendeeLimit: 10,
		linkRecurring: false,
		templateFile: '',
	},
	settings: [
		{
			type: 'group',
			heading: 'Calendar',
			items: [
				{
					name: 'First day of the week',
					desc: 'System default follows your language and region.',
					control: {
						type: 'dropdown',
						key: 'firstDay',
						options: {
							locale: 'System default',
							monday: 'Monday',
							sunday: 'Sunday',
							saturday: 'Saturday',
						},
					},
				},
				{
					name: 'Show week numbers',
					desc: 'Adds a column with the ISO week number to the left of each week.',
					control: { type: 'toggle', key: 'showWeekNumbers' },
				},
				{
					name: 'Calendars',
					desc: 'Choose which calendars to show. New calendars are shown automatically.',
					render: (setting, _group, api) => renderCalendarChoice(setting.controlEl, api),
				},
			],
		},
		{
			type: 'group',
			heading: 'Reminders',
			items: [
				{
					name: 'Show reminders',
					desc: 'List the reminders due on the day you view, below its events. Turning this on asks macOS to let Obsidian read your reminders. Selecting a reminder opens it in the Reminders app.',
					control: { type: 'toggle', key: 'showReminders' },
				},
				{
					name: 'Reminder lists',
					desc: 'Choose which lists to show. New lists are shown automatically.',
					render: (setting, _group, api) => renderReminderListChoice(setting.controlEl, api),
				},
				{
					name: 'Create reminders from notes',
					desc: 'Use the command Create reminder or the right-click menu. With text selected, the first line becomes the title. Without a selection, the note\'s title does, and the right-click menu of the note in the file explorer or More options offers it too. The reminder links back to the note, in its link field and as text in its notes. The link holds your vault name and the note path, and Reminders may sync it to iCloud. Works without Show reminders. The link to each reminder is also saved in the properties of the note.',
					render: () => undefined,
				},
				{
					name: 'Default list for new reminders',
					desc: 'The list the Create reminder dialog starts with. You can still pick another list in the dialog. Lists are read once Show reminders is on.',
					render: (setting, _group, api) => renderDefaultReminderList(setting.controlEl, api),
				},
				{
					name: 'Reminder property',
					desc: 'The note property that gets a link to each reminder made from the note. An icon in the note header opens them. Letters, digits, dash and underscore. Adding the link rewrites the note\'s properties, so their formatting may change.',
					control: { type: 'text', key: 'reminderProperty', placeholder: DEFAULT_PROPERTY },
				},
				{
					name: 'Show overdue reminders on today',
					desc: 'Also list unfinished reminders from earlier days when you view today.',
					control: { type: 'toggle', key: 'showOverdueReminders' },
				},
				{
					name: 'Show completed reminders',
					desc: 'Also list reminders you completed on the day you view, greyed out.',
					control: { type: 'toggle', key: 'showCompletedReminders' },
				},
			],
		},
		{
			type: 'group',
			heading: 'Daily notes',
			items: [
				{
					type: 'page',
					name: 'Event notes',
					desc: 'How an event is written into the daily note.',
					items: [
						{
							type: 'group',
							heading: 'Section in the daily note',
							items: [
								{
									name: 'Section heading',
									desc: 'The heading that event notes are added under. It is created if the daily note has none. Leave it empty to add them without a section.',
									control: { type: 'text', key: 'sectionHeading', placeholder: 'Meetings' },
								},
								{
									name: 'Section heading level',
									desc: 'The level used when the heading has to be created. The default template writes each event one level lower, as a level 3 heading.',
									control: {
										type: 'dropdown',
										key: 'headingLevel',
										options: {
											'1': 'Heading 1',
											'2': 'Heading 2',
											'3': 'Heading 3',
											'4': 'Heading 4',
											'5': 'Heading 5',
											'6': 'Heading 6',
										},
									},
								},
								{
									name: 'Order of events',
									desc: 'Where a new event goes in the section. By time puts it in time order among the events already there, with all-day events first. That needs entry headings that start with a time, like the default template. Without them, the event goes at the end.',
									control: {
										type: 'dropdown',
										key: 'order',
										options: {
											time: 'By time',
											end: 'At the end of the section',
											top: 'At the top of the section',
										},
									},
								},
							],
						},
						{
							type: 'group',
							heading: 'Entry',
							items: [
								{
									name: 'Skip events already in the note',
									desc: 'Do not add an event whose first line is already in the daily note.',
									control: { type: 'toggle', key: 'skipExisting' },
								},
								{
									name: 'Attendee limit',
									desc: 'The most attendees to list. The rest are shown as "+3 more". Use 0 to list everyone.',
									control: { type: 'number', key: 'attendeeLimit', min: 0 },
								},
								{
									name: 'Link recurring meetings',
									desc: 'Write the title of a recurring meeting as a [[link]], so every occurrence points to one note for the series.',
									control: { type: 'toggle', key: 'linkRecurring' },
								},
								{
									name: 'Entry template',
									render: (setting, _group, api) => renderTemplateSetting(setting, api),
								},
							],
						},
					],
				},
			],
		},
	],
	create: (ctx) => new CalendarFeature(ctx),
});
