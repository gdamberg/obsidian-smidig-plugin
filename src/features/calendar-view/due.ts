import * as chrono from 'chrono-node/en';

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
	const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
	const hours = t ? Number(t[1]) : 0;
	const minutes = t ? Number(t[2]) : 0;
	if (hours > 23 || minutes > 59) return null;
	const date = new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), hours, minutes);
	// A day like 2027-02-31 rolls over to March, which is not what was typed.
	if (date.getMonth() !== Number(d[2]) - 1) return null;
	return { date, hasTime: t !== null };
}

/** The parts EventKit wants: a time only when there is one. */
export interface DueParts {
	year: number;
	month: number;
	day: number;
	hour?: number;
	minute?: number;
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
