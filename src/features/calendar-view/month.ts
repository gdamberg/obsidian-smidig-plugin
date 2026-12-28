import { moment } from 'obsidian';

export type Moment = ReturnType<typeof moment>;

/** Always six weeks, so the calendar keeps the same height from month to month. */
export function monthGrid(month: Moment, firstDay: number): Moment[] {
	const first = month.clone().startOf('month');
	const offset = (first.day() - firstDay + 7) % 7;
	const start = first.subtract(offset, 'days');
	return Array.from({ length: 42 }, (_, i) => start.clone().add(i, 'days'));
}

/** Short weekday names, starting with `firstDay` (0 is Sunday). */
export function weekdayNames(firstDay: number): string[] {
	return Array.from({ length: 7 }, (_, i) =>
		moment()
			.day((firstDay + i) % 7)
			.format('dd'),
	);
}

export type FirstDay = 'locale' | 'monday' | 'sunday' | 'saturday';

/** 0 is Sunday, as in `moment().day()`. */
export function firstDayNumber(setting: FirstDay): number {
	switch (setting) {
		case 'monday':
			return 1;
		case 'sunday':
			return 0;
		case 'saturday':
			return 6;
		default:
			return moment.localeData().firstDayOfWeek();
	}
}
