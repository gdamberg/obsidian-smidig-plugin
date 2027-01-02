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

/**
 * A dropdown for the list new reminders start in. The lists are only read once
 * Show reminders is on, because reading them asks macOS for access.
 */
export function renderDefaultReminderList(
	el: HTMLElement,
	api: FeatureSettingsApi,
): void {
	const select = el.createEl('select', { cls: 'dropdown' });
	select.createEl('option', { value: '', text: 'Reminders default list' });
	const saved = api.get('reminderList') as string;
	if (!Platform.isMacOS) {
		select.disabled = true;
		return;
	}
	if (api.get('showReminders') !== true) {
		select.disabled = true;
		el.createDiv({ cls: CLS, text: 'Turn on Show reminders, then open this page again to choose a list.' });
		return;
	}
	select.disabled = true;
	void readReminderLists().then((result) => {
		if (!result.ok) {
			el.createDiv({ cls: CLS, text: 'Could not read your reminder lists.' });
			return;
		}
		for (const list of result.calendars) {
			select.createEl('option', { value: list.id, text: list.title });
		}
				const found = result.calendars.some((l) => l.id === saved);
		select.value = found ? saved : '';
		select.disabled = false;
		// The list was deleted, so stop keeping its id and use the default.
		if (saved && !found) void api.set('reminderList', '');
	});
	select.addEventListener('change', () => void api.set('reminderList', select.value));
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
		list.setText(`Only on macOS can ${noun} be read.`);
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
