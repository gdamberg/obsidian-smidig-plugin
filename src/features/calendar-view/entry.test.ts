import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_TEMPLATE, EntryOptions, renderEntry } from './entry';
import type { CalendarEvent } from '../../core/eventkit/eventkit';

/** Seconds since 1970 for a time on 27 December 2026, in the computer's time zone. */
function at(hour: number, minute: number): number {
	return new Date(2026, 11, 27, hour, minute).getTime() / 1000;
}

function event(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
	return {
		id: '1',
		title: 'Weekly sync',
		start: at(10, 0),
		end: at(11, 0),
		allDay: false,
		location: 'Room 4',
		notes: null,
		url: null,
		conferenceUrl: null,
		canceled: false,
		declined: false,
		recurring: false,
		organizer: null,
		attendees: ['Ann', 'Bo'],
		calendar: { id: 'c', title: 'Work', color: null },
		...overrides,
	};
}

const options: EntryOptions = {
	template: DEFAULT_TEMPLATE,
	attendeeLimit: 10,
	linkRecurring: false,
};

function text(ev: CalendarEvent, overrides: Partial<EntryOptions> = {}): string {
	return renderEntry(ev, { ...options, ...overrides }).text;
}

describe('renderEntry with the default template', () => {
	it('writes a heading and bullets', () => {
		assert.equal(
			text(event()),
			'### 10:00 Weekly sync\n- Attendees: Ann, Bo\n- Location: Room 4',
		);
	});

	it('reports the start as minutes after midnight', () => {
		assert.equal(renderEntry(event(), options).minutes, 600);
	});

	it('leaves out the lines that have nothing to show', () => {
		assert.equal(
			text(event({ location: null })),
			'### 10:00 Weekly sync\n- Attendees: Ann, Bo',
		);
		assert.equal(
			text(event({ attendees: [], location: null })),
			'### 10:00 Weekly sync',
		);
	});

	it('writes the URL and the notes', () => {
		assert.equal(
			text(event({ url: 'https://x.io/doc', notes: 'Agenda\nBring slides', attendees: [], location: null })),
			'### 10:00 Weekly sync\n- URL: https://x.io/doc\n- Notes: Agenda\n  Bring slides',
		);
	});

	it('writes "All day" for an all-day event, which sorts first', () => {
		const entry = renderEntry(event({ allDay: true }), options);
		assert.equal(entry.text.split('\n')[0], '### All day Weekly sync');
		assert.equal(entry.minutes, -1);
	});
});

describe('attendees', () => {
	const many = event({ attendees: ['A', 'B', 'C', 'D'] });
	const line = (limit: number) =>
		text(many, { attendeeLimit: limit }).split('\n')[1];

	it('lists only up to the limit and says how many more', () => {
		assert.equal(line(2), '- Attendees: A, B, +2 more');
	});

	it('lists everyone when the limit is 0', () => {
		assert.equal(line(0), '- Attendees: A, B, C, D');
	});
});

describe('recurring events', () => {
	const title = (ev: CalendarEvent, linkRecurring: boolean) =>
		text(ev, { linkRecurring }).split('\n')[0];

	it('links the title when asked to, with characters that are not allowed in a link removed', () => {
		assert.equal(
			title(event({ recurring: true, title: 'Team: Q&A [weekly]' }), true),
			'### 10:00 [[Team Q&A weekly]]',
		);
	});

	it('does not link a one-off event, or when not asked to', () => {
		assert.equal(title(event({ title: 'One-off' }), true), '### 10:00 One-off');
		assert.equal(title(event({ recurring: true }), false), '### 10:00 Weekly sync');
	});
});

describe('custom templates', () => {
	it('keeps a placeholder it does not know', () => {
		assert.equal(text(event(), { template: '{{title}} {{nope}}' }), 'Weekly sync {{nope}}');
	});

	it('writes a join link, and does not repeat a location that is that link', () => {
		const meet = event({
			location: 'https://meet.google.com/abc-defg-hij',
			attendees: [],
		});
		assert.equal(
			text(meet, { template: '{{title}}\n- {{location}}\n- {{meeting-link}}' }),
			'Weekly sync\n- [Join Google Meet](https://meet.google.com/abc-defg-hij)',
		);
	});

	it('falls back to the default template when the template is empty', () => {
		assert.equal(
			text(event({ attendees: [], location: null }), { template: '  ' }),
			'### 10:00 Weekly sync',
		);
	});

	it('indents later lines of multi-line notes under their bullet', () => {
		const ev = event({ notes: 'Line one\n\nLine two', attendees: [], location: null });
		assert.equal(
			text(ev, { template: '{{title}}\n- Notes: {{notes}}' }),
			'Weekly sync\n- Notes: Line one\n\n  Line two',
		);
		assert.equal(
			text(ev, { template: '{{title}}\n  - {{notes}}' }),
			'Weekly sync\n  - Line one\n\n    Line two',
		);
	});

	it('does not indent notes in a plain line', () => {
		const ev = event({ notes: 'Line one\n\nLine two' });
		assert.equal(text(ev, { template: '{{notes}}' }), 'Line one\n\nLine two');
	});

	it('turns HTML notes into plain text', () => {
		const ev = event({ notes: 'Line one<br>Line <b>two</b>' });
		assert.equal(text(ev, { template: '{{notes}}' }), 'Line one\nLine two');
	});

	it('drops the lines of a URL and notes that are missing', () => {
		assert.equal(
			text(event(), { template: '{{title}}\n- {{url}}\n- {{notes}}' }),
			'Weekly sync',
		);
	});
});
