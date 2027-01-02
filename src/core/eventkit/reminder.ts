// What EventKit gives and takes for reminders, shared by the features that use it.

export interface ReminderList {
	id: string;
	title: string;
	color: string | null;
}

export interface Reminder {
	/** EventKit's identifier for the reminder. */
	id: string;
	title: string;
	/** Due date in seconds since 1970. A date-only reminder is due at midnight. */
	due: number;
	/** False for a reminder due on a day, with no time. */
	hasTime: boolean;
	completed: boolean;
	/** Seconds since 1970, if completed. */
	completedAt: number | null;
	list: ReminderList;
}

/** The parts EventKit wants: a time only when there is one. */
export interface DueParts {
	year: number;
	month: number;
	day: number;
	hour?: number;
	minute?: number;
}

const SCHEME = 'x-apple-reminderkit://REMCDReminder/';

/** The link that opens a reminder in the Reminders app. */
export function reminderLink(id: string): string {
	return id.startsWith('x-apple-reminderkit://') ? id : `${SCHEME}${encodeURIComponent(id)}`;
}
