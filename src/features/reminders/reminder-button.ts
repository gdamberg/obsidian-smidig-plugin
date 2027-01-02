import type { App } from 'obsidian';
import { NoteLinkButtons } from '../../core/note-links/header-buttons';

/** A Lucide icon name. A checklist says "to do" and can't be mistaken for a notification. */
export const REMINDER_ICON = 'list-todo';

/**
 * The icon in the header of a note that has reminders linked in its properties.
 * One reminder opens in the Reminders app at once, several show a menu.
 */
export function reminderButtons(app: App, property: () => string): NoteLinkButtons {
	return new NoteLinkButtons(app, {
		property,
		prefix: 'x-apple-reminderkit://',
		icon: REMINDER_ICON,
		label: (count) => (count === 1 ? 'Open reminder' : `Open a reminder (${count})`),
		itemLabel: (index) => `Open reminder ${index}`,
		open: (link) => activeWindow.open(link),
	});
}
