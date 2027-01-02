// A note property that holds links to things made from the note, such as
// reminders. Pure helpers, so they are tested without Obsidian.

/** A property name that is safe to write as a YAML key, or the fallback. */
export function propertyName(value: unknown, fallback: string): string {
	const name = typeof value === 'string' ? value.trim() : '';
	return /^[\p{L}\p{N}_-]+$/u.test(name) ? name : fallback;
}

/** The values in a property that start with `prefix`. The value may be a list or a single text. */
export function linksIn(value: unknown, prefix: string): string[] {
	const items: unknown[] = Array.isArray(value) ? value : [value];
	return items.filter((v): v is string => typeof v === 'string' && v.startsWith(prefix));
}

/**
 * The property value after adding `link`: every earlier value is kept,
 * including text that is not a link, and the link is not added twice.
 */
export function withLink(value: unknown, link: string): unknown[] {
	const items: unknown[] = Array.isArray(value)
		? value
		: value === undefined || value === null || value === ''
			? []
			: [value];
	return items.includes(link) ? items : [...items, link];
}
