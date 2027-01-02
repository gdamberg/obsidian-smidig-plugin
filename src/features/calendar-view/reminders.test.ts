import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { type Reminder, reminderLink, remindersForDay } from './reminders';

const list = (id: string) => ({ id, title: id, color: null });

// Local times, so the tests don't depend on the time zone of the machine.
const day = (d: number) => new Date(2027, 0, d, 0, 0, 0);
const time = (d: number, h: number, m = 0) => new Date(2027, 0, d, h, m, 0);
const local = (d: number, h: number, m = 0): Reminder['due'] => time(d, h, m).getTime() / 1000;

function opts(viewed: number, nowDay: number, nowHour = 12, extra = {}) {
	return {
		start: day(viewed),
		end: day(viewed + 1),
		now: time(nowDay, nowHour),
		showOverdue: true,
		showCompleted: false,
		hiddenLists: [] as string[],
		...extra,
	};
}

const r = (title: string, d: number, h: number | null, extra: Partial<Reminder> = {}): Reminder => ({
	id: title,
	title,
	due: local(d, h ?? 0),
	hasTime: h !== null,
	completed: false,
	completedAt: null,
	list: list('home'),
	...extra,
});

const titles = (rows: { reminder: Reminder }[]) => rows.map((x) => x.reminder.title);

describe('remindersForDay', () => {
	it('lists reminders due that day: day-only first, then by time', () => {
		const rows = remindersForDay(
			[r('late', 5, 15), r('early', 5, 9), r('allday', 5, null), r('other day', 6, 9)],
			opts(5, 5, 8),
		);
		assert.deepEqual(titles(rows), ['allday', 'early', 'late']);
	});

	it('marks a timed reminder overdue only after its time', () => {
		const rows = remindersForDay([r('a', 5, 9), r('b', 5, 15)], opts(5, 5, 12));
		assert.deepEqual(rows.map((x) => x.overdue), [true, false]);
	});

	it('does not mark a day-only reminder overdue on its own day', () => {
		const rows = remindersForDay([r('a', 5, null)], opts(5, 5, 23));
		assert.equal(rows[0]?.overdue, false);
	});

	it('shows earlier unfinished reminders on today, oldest first, before the rest', () => {
		const rows = remindersForDay(
			[r('today', 5, 9), r('old', 2, 9), r('older', 1, null)],
			opts(5, 5, 8),
		);
		assert.deepEqual(titles(rows), ['older', 'old', 'today']);
		assert.deepEqual(rows.map((x) => x.overdue), [true, true, false]);
	});

	it('does not show earlier reminders on another day, or when the setting is off', () => {
		const old = [r('old', 2, 9)];
		assert.deepEqual(remindersForDay(old, opts(6, 5)), []);
		assert.deepEqual(remindersForDay(old, opts(5, 5, 12, { showOverdue: false })), []);
		assert.deepEqual(remindersForDay(old, opts(1, 5)), []);
	});

	it('marks a reminder on a past day as overdue when it is still open', () => {
		const rows = remindersForDay([r('old', 2, null)], opts(2, 5));
		assert.equal(rows[0]?.overdue, true);
	});

	it('leaves out hidden lists', () => {
		const rows = remindersForDay(
			[r('a', 5, 9, { list: list('work') }), r('b', 5, 10)],
			opts(5, 5, 8, { hiddenLists: ['work'] }),
		);
		assert.deepEqual(titles(rows), ['b']);
	});

	it('shows completed reminders only when asked, on the day they were completed, last', () => {
		const done = r('done', 2, 9, { completed: true, completedAt: local(5, 7) });
		const all = [r('open', 5, 9), done];
		assert.deepEqual(titles(remindersForDay(all, opts(5, 5, 8))), ['open']);
		const rows = remindersForDay(all, opts(5, 5, 8, { showCompleted: true }));
		assert.deepEqual(titles(rows), ['open', 'done']);
		assert.equal(rows[1]?.overdue, false);
		// The next day, the done one is gone, and the open one is now overdue.
		assert.deepEqual(titles(remindersForDay(all, opts(6, 6, 8, { showCompleted: true }))), ['open']);
	});

	it('falls back to the due date for a completed reminder without a completion time', () => {
		const done = r('done', 5, 9, { completed: true, completedAt: null });
		assert.deepEqual(titles(remindersForDay([done], opts(5, 5, 8, { showCompleted: true }))), ['done']);
	});
});

describe('reminderLink', () => {
	it('builds the Reminders link from an id', () => {
		assert.equal(
			reminderLink('ABC-123'),
			'x-apple-reminderkit://REMCDReminder/ABC-123',
		);
	});
	it('keeps a link it is given', () => {
		assert.equal(
			reminderLink('x-apple-reminderkit://REMCDReminder/ABC'),
			'x-apple-reminderkit://REMCDReminder/ABC',
		);
	});
});
