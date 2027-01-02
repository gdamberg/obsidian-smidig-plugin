import { moment } from 'obsidian';
import type { CalendarEvent } from '../../core/eventkit/eventkit';
import { findMeetingLink } from './meeting-link';
import { plainNotes } from './notes-text';

/** What the user can change about how an event is written into a note. */
export interface EntryOptions {
	template: string;
	/** Most attendees to list. 0 lists everyone. */
	attendeeLimit: number;
	/** Write the title of a recurring event as a [[link]], so each series gets one note. */
	linkRecurring: boolean;
}

export const DEFAULT_TEMPLATE = [
	'### {{time}} {{title}}',
	'- Attendees: {{attendees}}',
	'- Location: {{location}}',
	'- URL: {{url}}',
	'- Notes: {{notes}}',
].join('\n');

export interface Entry {
	text: string;
	/** Start time as minutes after midnight. -1 for all-day events. */
	minutes: number;
}

/** A title that is safe inside [[ ]]. */
function linkTarget(title: string): string {
	return title.replace(/[[\]#^|\\/:]/g, ' ').replace(/\s+/g, ' ').trim();
}

function attendeeText(event: CalendarEvent, limit: number): string {
	const names = event.attendees;
	if (limit <= 0 || names.length <= limit) return names.join(', ');
	return [...names.slice(0, limit), `+${names.length - limit} more`].join(', ');
}

function values(event: CalendarEvent, options: EntryOptions): Record<string, string> {
	const meeting = findMeetingLink(event);
	const title =
		options.linkRecurring && event.recurring && linkTarget(event.title)
			? `[[${linkTarget(event.title)}]]`
			: event.title;
	return {
		time: event.allDay ? 'All day' : moment.unix(event.start).format('HH:mm'),
		title,
		attendees: attendeeText(event, options.attendeeLimit),
		// A location that is only the meeting link would repeat {{meeting-link}}.
		location: event.location && event.location !== meeting?.url ? event.location : '',
		'meeting-link': meeting ? `[${meeting.label}](${meeting.url})` : '',
		url: event.url ?? '',
		notes: event.notes ? plainNotes(event.notes) : '',
	};
}

/**
 * A value with several lines, such as the notes, would break out of a bullet.
 * Indent its later lines so they stay under the line they came from.
 */
function indentContinuation(text: string, templateLine: string): string {
	const [first, ...rest] = text.split('\n');
	if (rest.length === 0) return text;
	const bullet = /^(\s*)(?:[-*+]|\d+\.)\s+/.exec(templateLine);
	const indent = bullet ? ' '.repeat(bullet[0].length) : (/^\s*/.exec(templateLine)?.[0] ?? '');
	return [first, ...rest.map((l) => (l.trim() ? indent + l : ''))].join('\n');
}

/**
 * Fills in the template. A line whose placeholders are all empty is left out,
 * so an event without a location doesn't get an empty "Location:" bullet.
 */
export function renderEntry(event: CalendarEvent, options: EntryOptions): Entry {
	const filled = values(event, options);
	const placeholder = /{{\s*([\w-]+)\s*}}/g;
	const lines: string[] = [];

	for (const line of (options.template.trim() || DEFAULT_TEMPLATE).split('\n')) {
		const names = [...line.matchAll(placeholder)].map((m) => m[1] ?? '');
		if (names.length > 0 && names.every((n) => n in filled && !filled[n])) continue;
		const text = line.replace(placeholder, (all, name: string) => filled[name] ?? all);
		lines.push(indentContinuation(text, line));
	}

	const start = moment.unix(event.start);
	return {
		text: lines.join('\n').trimEnd(),
		minutes: event.allDay ? -1 : start.hours() * 60 + start.minutes(),
	};
}
