import * as chrono from 'chrono-node/en';
import type { DueParts } from '../../core/eventkit/reminder';

/** When a reminder is due: a day, and a time of day only if one was given. */
export interface Due {
	date: Date;
	hasTime: boolean;
}

/**
 * Reads a due date such as "tomorrow", "friday 3pm" or "15 march" in local
 * time. Ambiguous input means the future. The whole text has to be a date, so
 * "tomorrow buy milk" is not. `ref` is "now", passed in so tests can fix it.
 */
export function parseDue(text: string, ref: Date = new Date()): Due | null {
	const value = text.trim();
	if (!value) return null;
	const results = chrono.parse(value, ref, { forwardDate: true });
	const [only] = results;
	if (results.length !== 1 || !only || only.text.length !== value.length) return null;
	const hasTime = only.start.isCertain('hour');
	const date = only.start.date();
	return hasTime
		? { date: new Date(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes()), hasTime }
		: { date: new Date(date.getFullYear(), date.getMonth(), date.getDate()), hasTime };
}

/** Reads the values of a date input (YYYY-MM-DD) and a time input (HH:mm, may be empty). */
export function dueFromInputs(day: string, time: string): Due | null {
	const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim());
	if (!d) return null;
	const text = time.trim();
	const t = /^(\d{1,2}):(\d{2})$/.exec(text);
	// A time that was typed but can't be read is an error, not "no time".
	if (text && !t) return null;
	const hours = t ? Number(t[1]) : 0;
	const minutes = t ? Number(t[2]) : 0;
	if (hours > 23 || minutes > 59) return null;
	// setFullYear keeps a year below 100, which the Date constructor would map to 19xx.
	const date = new Date(2000, 0, 1, hours, minutes);
	date.setFullYear(Number(d[1]), Number(d[2]) - 1, Number(d[3]));
	// A day like 2027-02-31 rolls over to March, which is not what was typed.
	if (date.getMonth() !== Number(d[2]) - 1) return null;
	return { date, hasTime: t !== null };
}

export function dueParts(due: Due): DueParts {
	const { date } = due;
	const parts: DueParts = { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
	if (due.hasTime) {
		parts.hour = date.getHours();
		parts.minute = date.getMinutes();
	}
	return parts;
}
