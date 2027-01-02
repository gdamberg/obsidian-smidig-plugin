import { Platform } from 'obsidian';
import { EVENTKIT_SCRIPT } from './script';
import type { DueParts, Reminder } from './reminder';

export interface CalendarInfo {
	id: string;
	title: string;
	color: string | null;
}

export interface CalendarEvent {
	/** Same for every occurrence of a recurring event. */
	id: string;
	title: string;
	/** Seconds since 1970. */
	start: number;
	end: number;
	allDay: boolean;
	location: string | null;
	notes: string | null;
	url: string | null;
	/** The Video Call field of the Calendar app. */
	conferenceUrl: string | null;
	canceled: boolean;
	declined: boolean;
	recurring: boolean;
	organizer: string | null;
	/** Everyone invited except you. */
	attendees: string[];
	calendar: CalendarInfo;
}

export type EventsResult =
	| { ok: true; events: CalendarEvent[] }
	| { ok: false; reason: 'access' | 'failed'; detail?: string };

interface RawEvent extends Omit<CalendarEvent, 'calendar'> {
	calendar: Partial<CalendarInfo>;
}

type Raw = {
	error?: string;
	status?: number;
	events?: RawEvent[];
	calendars?: Partial<CalendarInfo>[];
	message?: string;
	created?: boolean;
	id?: string;
	list?: string;
	reminders?: (Omit<Reminder, 'list'> & { list: Partial<CalendarInfo> })[];
};

/**
 * Runs the EventKit script. `child_process` is loaded here, not at the top of
 * the file, so a phone, where it doesn't exist, can still load the plugin.
 */
let queue: Promise<unknown> = Promise.resolve();

/** One script at a time, so the permission dialog is only ever asked once. */
function runScript(args: string[]): Promise<Raw> {
	const next = queue.then(() => runNow(args));
	queue = next.catch(() => undefined);
	return next;
}

function runNow(args: string[]): Promise<Raw> {
	if (!Platform.isDesktop) {
		return Promise.reject(new Error('Not available on mobile.'));
	}
	// `import()` is left as is by the bundler and can't find Node modules in Obsidian.
	const { execFile } = require('child_process') as typeof import('child_process');
	return new Promise((resolve, reject) => {
		execFile(
			'osascript',
			['-l', 'JavaScript', '-e', EVENTKIT_SCRIPT, ...args],
			// Long enough to answer the macOS permission dialog.
			{ timeout: 130_000, maxBuffer: 16 * 1024 * 1024 },
			(error, stdout, stderr) => {
				if (error) return reject(new Error(stderr.trim() || error.message));
				try {
					resolve(JSON.parse(stdout) as Raw);
				} catch {
					reject(new Error(`Unexpected output: ${stdout.slice(0, 200)}`));
				}
			},
		);
	});
}

/** Events that overlap [start, end), as Date objects. Declined and cancelled ones are left out. */
export async function readEvents(start: Date, end: Date): Promise<EventsResult> {
	try {
		const raw = await runScript([
			'events',
			String(start.getTime() / 1000),
			String(end.getTime() / 1000),
		]);
		if (raw.error === 'access') return { ok: false, reason: 'access' };
		const events = (raw.events ?? [])
			.filter((e) => !e.canceled && !e.declined)
			.map((e) => ({
				...e,
				title: e.title ?? '(No title)',
				calendar: {
					id: e.calendar.id ?? '',
					title: e.calendar.title ?? '',
					color: e.calendar.color ?? null,
				},
			}));
		return { ok: true, events };
	} catch (error) {
		console.error('Smidig: could not read calendar events', error);
		return {
			ok: false,
			reason: 'failed',
			detail: error instanceof Error ? error.message : String(error),
		};
	}
}

export type CalendarsResult =
	| { ok: true; calendars: CalendarInfo[] }
	| { ok: false };

/** Every calendar that can hold events, sorted by name. */
export async function readCalendars(): Promise<CalendarsResult> {
	try {
		const raw = await runScript(['calendars']);
		if (raw.error) return { ok: false };
		const calendars = (raw.calendars ?? []).map((c) => ({
			id: c.id ?? '',
			title: c.title ?? '',
			color: c.color ?? null,
		}));
		calendars.sort((a, b) => a.title.localeCompare(b.title));
		return { ok: true, calendars };
	} catch (error) {
		console.error('Smidig: could not read calendars', error);
		return { ok: false };
	}
}

export type RemindersResult =
	| { ok: true; reminders: Reminder[] }
	| { ok: false; reason: 'access' | 'failed'; detail?: string };

/**
 * Reminders due in [start, end), and with `overdue` every unfinished one due
 * before `end`. With `completed`, ones completed in the range too.
 */
export async function readReminders(
	start: Date,
	end: Date,
	overdue: boolean,
	completed: boolean,
): Promise<RemindersResult> {
	try {
		const raw = await runScript([
			'reminders',
			String(start.getTime() / 1000),
			String(end.getTime() / 1000),
			overdue ? '1' : '0',
			completed ? '1' : '0',
		]);
		if (raw.error === 'access') return { ok: false, reason: 'access' };
		const reminders = (raw.reminders ?? []).map((r) => ({
			...r,
			title: r.title ?? '(No title)',
			list: {
				id: r.list.id ?? '',
				title: r.list.title ?? '',
				color: r.list.color ?? null,
			},
		}));
		return { ok: true, reminders };
	} catch (error) {
		console.error('Smidig: could not read reminders', error);
		return {
			ok: false,
			reason: 'failed',
			detail: error instanceof Error ? error.message : String(error),
		};
	}
}

/**
 * Asks macOS to let Obsidian read reminders, which shows its dialog the first
 * time. Used when the setting is switched on, so the question comes then and
 * not whenever the calendar is next opened.
 */
export async function requestRemindersAccess(): Promise<'allowed' | 'denied' | 'failed'> {
	try {
		const raw = await runScript(['reminders-access']);
		return raw.error === 'access' ? 'denied' : 'allowed';
	} catch (error) {
		console.error('Smidig: could not ask for access to reminders', error);
		return 'failed';
	}
}

export interface NewReminder {
	title: string;
	notes: string;
	/** A link shown in the reminder. */
	url: string;
	/** A reminder list id, or empty for the default list. */
	listId: string;
	due: DueParts | null;
}

export type CreateResult =
	| { ok: true; list: string; id: string }
	| { ok: false; reason: 'access' | 'failed'; detail?: string };

/** Adds one reminder to the Reminders app. Nothing existing is changed. */
export async function createReminder(reminder: NewReminder): Promise<CreateResult> {
	try {
		const raw = await runScript(['create-reminder', JSON.stringify(reminder)]);
		if (raw.error === 'access') return { ok: false, reason: 'access' };
		if (raw.error) return { ok: false, reason: 'failed', detail: raw.message };
		return { ok: true, list: raw.list ?? '', id: raw.id ?? '' };
	} catch (error) {
		console.error('Smidig: could not create the reminder', error);
		return {
			ok: false,
			reason: 'failed',
			detail: error instanceof Error ? error.message : String(error),
		};
	}
}

/**
 * Whether Obsidian may read reminders, without asking. `not-asked` means
 * macOS has not shown its dialog yet.
 */
export async function readRemindersStatus(): Promise<'allowed' | 'not-asked' | 'denied' | 'failed'> {
	try {
		const raw = await runScript(['reminders-status']);
		if (raw.status === 3) return 'allowed';
		return raw.status === 0 ? 'not-asked' : 'denied';
	} catch (error) {
		console.error('Smidig: could not check access to reminders', error);
		return 'failed';
	}
}

/** Every reminder list, sorted by name. */
export async function readReminderLists(): Promise<CalendarsResult> {
	try {
		const raw = await runScript(['reminder-lists']);
		if (raw.error) return { ok: false };
		const calendars = (raw.calendars ?? []).map((c) => ({
			id: c.id ?? '',
			title: c.title ?? '',
			color: c.color ?? null,
		}));
		calendars.sort((a, b) => a.title.localeCompare(b.title));
		return { ok: true, calendars };
	} catch (error) {
		console.error('Smidig: could not read reminder lists', error);
		return { ok: false };
	}
}

const FALLBACK_COLORS = [
	'var(--color-red)',
	'var(--color-orange)',
	'var(--color-yellow)',
	'var(--color-green)',
	'var(--color-cyan)',
	'var(--color-blue)',
	'var(--color-purple)',
	'var(--color-pink)',
];

/** The calendar's colour from the Calendar app, or a steady stand-in if macOS gave none. */
export function calendarColor(calendar: CalendarInfo): string {
	if (calendar.color) return calendar.color;
	let hash = 0;
	for (const ch of calendar.id) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
	return FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length] ?? 'var(--text-faint)';
}
