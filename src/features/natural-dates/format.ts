import { moment } from 'obsidian';

export const DEFAULT_FORMAT = 'YYYY-MM-DD';

/** Writes a date in local time with a moment format. Empty falls back to the default. */
export function formatDate(date: Date, format: string): string {
	const text = format.trim() ? moment(date).format(format) : '';
	return text || moment(date).format(DEFAULT_FORMAT);
}
