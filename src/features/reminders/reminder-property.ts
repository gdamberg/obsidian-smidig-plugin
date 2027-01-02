// The note property that links a note to the reminders made from it. Pure
// helpers, so they are tested without Obsidian.

export const DEFAULT_PROPERTY = 'reminders';

/** A property name that is safe to write as a YAML key, or the default. */
export function propertyName(value: unknown): string {
	const name = typeof value === 'string' ? value.trim() : '';
	return /^[\p{L}\p{N}_-]+$/u.test(name) ? name : DEFAULT_PROPERTY;
}

const isLink = (value: unknown): value is string =>
	typeof value === 'string' && value.startsWith('x-apple-reminderkit://');

/** The reminder links in a property value, which may be a list or a single text. */
export function reminderLinks(value: unknown): string[] {
	const items: unknown[] = Array.isArray(value) ? value : [value];
	return items.filter(isLink);
}

/**
 * The property value after adding `link`: every earlier value is kept,
 * including text that is not a reminder link, and the link is not added twice.
 */
export function withReminderLink(value: unknown, link: string): unknown[] {
	const items: unknown[] = Array.isArray(value)
		? value
		: value === undefined || value === null || value === ''
			? []
			: [value];
	return items.includes(link) ? items : [...items, link];
}
