import { moment, Notice, Platform } from 'obsidian';
import { defineFeature, Feature } from '../../core/feature';
import { AddSettings, addEvents } from './add-events';
import { renderCalendarChoice } from './calendar-choice';
import { DEFAULT_TEMPLATE } from './entry';
import { readEvents } from './eventkit';
import type { FirstDay } from './month';
import { CalendarView, VIEW_TYPE } from './view';

interface CalendarSettings extends AddSettings {
	firstDay: FirstDay;
	showWeekNumbers: boolean;
	/** Ids of calendars switched off. New calendars are on. */
	hiddenCalendars: string[];
}

class CalendarFeature extends Feature<CalendarSettings> {
	onload() {
		// Written for macOS only. Everything else leaves the feature idle.
		if (!Platform.isMacOS) return;

		this.addView(
			VIEW_TYPE,
			(leaf) => new CalendarView(leaf, {
					firstDay: () => this.settings.firstDay,
					showWeekNumbers: () => this.settings.showWeekNumbers,
					hiddenCalendars: () => this.settings.hiddenCalendars,
					addEvents: (events, day) =>
						addEvents(this.app, this.settings, events, day),
				}),
		);
		this.addRibbonIcon('calendar-days', 'Open calendar', () => void this.reveal());
		this.addCommand({
			id: 'open-calendar',
			name: 'Open calendar',
			callback: () => void this.reveal(),
		});
		this.addCommand({
			id: 'add-todays-events',
			name: "Add today's events",
			callback: () => void this.addToday(),
		});
	}

	/** Adds every event of today to today's daily note. */
	private async addToday(): Promise<void> {
		const today = moment();
		const result = await readEvents(
			today.clone().startOf('day').toDate(),
			today.clone().add(1, 'day').startOf('day').toDate(),
		);
		if (!result.ok) {
			new Notice('Could not read your calendar.');
			return;
		}
		const hidden = new Set(this.settings.hiddenCalendars);
		const events = result.events.filter((e) => !hidden.has(e.calendar.id));
		await addEvents(this.app, this.settings, events, today);
	}

	onSettingsChange() {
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
	name: 'Calendar view',
	description:
		'A month calendar in the sidebar that opens and creates your daily notes. macOS only.',
	defaultSettings: {
		firstDay: 'locale',
		showWeekNumbers: false,
		hiddenCalendars: [],
		sectionHeading: 'Meetings',
		headingLevel: '2',
		placement: 'end',
		orderByTime: true,
		skipExisting: true,
		attendeeLimit: 10,
		linkRecurring: false,
		template: DEFAULT_TEMPLATE,
	},
	settings: [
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
			name: 'Add events at',
			desc: 'Where in the section new events go, when time order does not decide.',
			control: {
				type: 'dropdown',
				key: 'placement',
				options: { end: 'End of the section', top: 'Top of the section' },
			},
		},
		{
			name: 'Order by time',
			desc: 'Put each event in time order among the events already in the note. All-day events go first. This needs entry headings that start with a time, like the default template.',
			control: { type: 'toggle', key: 'orderByTime' },
		},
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
			desc: 'How an event is written. Placeholders: {{time}}, {{title}}, {{attendees}}, {{location}} and {{meeting-link}}. A line whose placeholders are all empty is left out.',
			control: { type: 'textarea', key: 'template' },
		},
	],
	create: (ctx) => new CalendarFeature(ctx),
});
