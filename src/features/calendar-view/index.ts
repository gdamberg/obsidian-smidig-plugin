import { Platform } from 'obsidian';
import { defineFeature, Feature } from '../../core/feature';
import { renderCalendarChoice } from './calendar-choice';
import type { FirstDay } from './month';
import { CalendarView, VIEW_TYPE } from './view';

interface CalendarSettings {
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
	],
	create: (ctx) => new CalendarFeature(ctx),
});
