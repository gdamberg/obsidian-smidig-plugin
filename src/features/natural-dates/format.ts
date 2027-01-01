import { moment } from 'obsidian';

export const DEFAULT_FORMAT = 'YYYY-MM-DD';

/** Writes a date in local time with a moment format. Empty falls back to the default. */
export function formatDate(date: Date, format: string): string {
	const text = format.trim() ? moment(date).format(format) : '';
	return text || moment(date).format(DEFAULT_FORMAT);
}

export const DEFAULT_TRIGGER = '@';

/** The trigger marker to use: 1 to 3 characters without whitespace, else `@`. */
export function resolveMarker(value: string): string {
	const marker = value.trim();
	return marker.length >= 1 && marker.length <= 3 && !/\s/.test(marker)
		? marker
		: DEFAULT_TRIGGER;
}
