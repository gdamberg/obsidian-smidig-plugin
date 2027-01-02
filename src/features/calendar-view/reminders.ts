// Which reminders to show for a day. Pure logic, so it is tested without macOS.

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

export interface ReminderRow {
	reminder: Reminder;
	/** Past due and not done. */
	overdue: boolean;
}

export interface DayOptions {
	/** The day to show, from midnight to the next midnight. */
	start: Date;
	end: Date;
	now: Date;
	/** Show earlier, unfinished reminders too. Only applies when the day is today. */
	showOverdue: boolean;
	showCompleted: boolean;
	hiddenLists: readonly string[];
}

const seconds = (date: Date) => date.getTime() / 1000;

/** The reminders to list for the day, in the order to show them. */
export function remindersForDay(
	reminders: readonly Reminder[],
	options: DayOptions,
): ReminderRow[] {
	const start = seconds(options.start);
	const end = seconds(options.end);
	const now = seconds(options.now);
	const isToday = now >= start && now < end;
	const hidden = new Set(options.hiddenLists);

	const inDay = (s: number) => s >= start && s < end;
	const earlier: ReminderRow[] = [];
	const dated: ReminderRow[] = [];
	const done: ReminderRow[] = [];

	for (const reminder of reminders) {
		if (hidden.has(reminder.list.id)) continue;

		if (reminder.completed) {
			const when = reminder.completedAt ?? reminder.due;
			if (options.showCompleted && inDay(when)) done.push({ reminder, overdue: false });
			continue;
		}

		// A reminder with a time is late once the time has passed, one with only
		// a day is late once that day is over.
		const overdue = reminder.hasTime ? reminder.due < now : reminder.due < todayStart(options.now);
		if (inDay(reminder.due)) dated.push({ reminder, overdue });
		else if (reminder.due < start && isToday && options.showOverdue) {
			earlier.push({ reminder, overdue: true });
		}
	}

	const byDue = (a: ReminderRow, b: ReminderRow) =>
		a.reminder.due - b.reminder.due || a.reminder.title.localeCompare(b.reminder.title);
	// A day-only reminder goes before the timed ones.
	dated.sort(
		(a, b) => Number(b.reminder.hasTime === false) - Number(a.reminder.hasTime === false) || byDue(a, b),
	);
	done.sort(
		(a, b) =>
			(a.reminder.completedAt ?? a.reminder.due) - (b.reminder.completedAt ?? b.reminder.due),
	);
	return [...earlier.sort(byDue), ...dated, ...done];
}

function todayStart(now: Date): number {
	const day = new Date(now);
	day.setHours(0, 0, 0, 0);
	return seconds(day);
}

const SCHEME = 'x-apple-reminderkit://REMCDReminder/';

/** The link that opens a reminder in the Reminders app. */
export function reminderLink(id: string): string {
	return id.startsWith('x-apple-reminderkit://') ? id : `${SCHEME}${encodeURIComponent(id)}`;
}
