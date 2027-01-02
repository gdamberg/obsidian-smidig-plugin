import { Notice, Platform } from 'obsidian';
import { requestRemindersAccess } from '../../core/eventkit/eventkit';
import { defineFeature, Feature } from '../../core/feature';
import { AddSettings, addEvent } from './add-events';
import { renderCalendarChoice, renderReminderListChoice } from './calendar-choice';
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
}

class CalendarFeature extends Feature<CalendarSettings> {
	/** To notice the moment Show reminders is switched on. */
	private remindersWereOn = false;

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
		this.addRibbonIcon('calendar-days', 'Open calendar', () => void this.reveal());
		this.addCommand({
			id: 'open-calendar',
			name: 'Open calendar',
			callback: () => void this.reveal(),
		});
	}

	onSettingsChange() {
		if (Platform.isMacOS && this.settings.showReminders && !this.remindersWereOn) {
			void this.askForReminders();
		}
		this.remindersWereOn = this.settings.showReminders;
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
			if (leaf.view instanceof CalendarView) leaf.view.refresh();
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
