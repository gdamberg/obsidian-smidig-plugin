import { linksIn, propertyName as cleanName, withLink } from '../../core/note-links/property';

export const DEFAULT_PROPERTY = 'reminders';

/** A property name that is safe to write as a YAML key, or the default. */
export function propertyName(value: unknown): string {
	return cleanName(value, DEFAULT_PROPERTY);
}

/** The reminder links in a property value, which may be a list or a single text. */
export function reminderLinks(value: unknown): string[] {
	return linksIn(value, 'x-apple-reminderkit://');
}

/** The property value after adding a reminder link, without repeating it. */
export const withReminderLink = withLink;
