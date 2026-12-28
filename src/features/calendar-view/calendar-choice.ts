import { Platform } from 'obsidian';
import type { FeatureSettingsApi } from '../../core/feature';
import { calendarColor, readCalendars } from './eventkit';

const CLS = 'smidig-calendar-choice';

/** A checkbox per calendar, in the colour the Calendar app gives it. */
export function renderCalendarChoice(
	el: HTMLElement,
	api: FeatureSettingsApi,
): void {
	const list = el.createDiv({ cls: CLS });
	if (!Platform.isMacOS) {
		list.setText('Calendars can only be read on macOS.');
		return;
	}
	list.setText('Loading calendars…');

	void readCalendars().then((result) => {
		list.empty();
		if (!result.ok) {
			list.setText('Could not read your calendars. Check that Obsidian may access them.');
			return;
		}
		const hidden = new Set(api.get('hiddenCalendars') as string[]);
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
				void api.set('hiddenCalendars', [...hidden]);
			});
		}
	});
}
