import { Platform } from 'obsidian';
import type { FeatureSettingsApi } from '../../core/feature';
import { calendarColor, readCalendars, readReminderLists } from '../../core/eventkit/eventkit';

const CLS = 'smidig-calendar-choice';

/** A checkbox per calendar, in the colour the Calendar app gives it. */
export function renderCalendarChoice(
	el: HTMLElement,
	api: FeatureSettingsApi,
): void {
	renderChoice(el, api, 'hiddenCalendars', 'calendars', readCalendars);
}

/**
 * A checkbox per reminder list. Reading them asks macOS for access to
 * Reminders, so nothing is read until Show reminders is on.
 */
export function renderReminderListChoice(
	el: HTMLElement,
	api: FeatureSettingsApi,
): void {
	if (api.get('showReminders') !== true) {
		el.createDiv({
			cls: CLS,
			text: 'Turn on Show reminders, then open this page again to choose lists.',
		});
		return;
	}
	renderChoice(el, api, 'hiddenReminderLists', 'reminder lists', readReminderLists);
}

function renderChoice(
	el: HTMLElement,
	api: FeatureSettingsApi,
	key: 'hiddenCalendars' | 'hiddenReminderLists',
	noun: string,
	read: typeof readCalendars,
): void {
	const list = el.createDiv({ cls: CLS });
	if (!Platform.isMacOS) {
		list.setText(`${noun.charAt(0).toUpperCase()}${noun.slice(1)} can only be read on macOS.`);
		return;
	}
	list.setText(`Loading ${noun}…`);

	void read().then((result) => {
		list.empty();
		if (!result.ok) {
			list.setText(`Could not read your ${noun}. Check that Obsidian may access them.`);
			return;
		}
		const hidden = new Set(api.get(key) as string[]);
		for (const calendar of result.calendars) {
			const row = list.createEl('label', { cls: `${CLS}-row` });
			const box = row.createEl('input', { type: 'checkbox' });
			box.checked = !hidden.has(calendar.id);
			row.createSpan({ cls: `${CLS}-dot` }).style.backgroundColor =
				calendarColor(calendar);
			row.createSpan({ text: calendar.title });
			box.addEventListener('change', () => {
				if (box.checked) hidden.delete(calendar.id);
				else hidden.add(calendar.id);
				void api.set(key, [...hidden]);
			});
		}
	});
}
