import * as chrono from 'chrono-node/en';

/**
 * Resolves natural-language text such as "tomorrow" or "next friday" to a
 * local calendar date, or null. Ambiguous input means the future ("friday" is
 * the coming Friday). The whole text has to be a date: "today is busy" is not.
 * Any time of day is dropped. `ref` is "now", passed in so tests can fix it.
 */
export function resolveDate(query: string, ref: Date = new Date()): Date | null {
	const text = query.trim();
	if (!text) return null;
	const results = chrono.parse(text, ref, { forwardDate: true });
	const [only] = results;
	if (results.length !== 1 || !only || only.text.length !== text.length) {
		return null;
	}
	const date = only.start.date();
	return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}
