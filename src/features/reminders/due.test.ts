import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dueFromInputs, dueParts, parseDue } from './due';

// Wednesday 5 January 2027, 10:00 local time.
const NOW = new Date(2027, 0, 5, 10, 0);

describe('parseDue', () => {
	it('reads a day without a time', () => {
		const due = parseDue('tomorrow', NOW);
		assert.equal(due?.hasTime, false);
		assert.deepEqual(due?.date, new Date(2027, 0, 6));
	});

	it('reads a day with a time', () => {
		const due = parseDue('tomorrow 3pm', NOW);
		assert.equal(due?.hasTime, true);
		assert.deepEqual(due?.date, new Date(2027, 0, 6, 15, 0));
	});

	it('prefers the future', () => {
		assert.deepEqual(parseDue('friday', NOW)?.date, new Date(2027, 0, 8));
		assert.deepEqual(parseDue('monday', NOW)?.date, new Date(2027, 0, 11));
	});

	it('is null for empty text, junk, or text that is only partly a date', () => {
		for (const text of ['', '  ', 'soon', 'tomorrow buy milk']) {
			assert.equal(parseDue(text, NOW), null);
		}
	});
});

describe('dueFromInputs', () => {
	it('reads a day, with or without a time', () => {
		assert.deepEqual(dueFromInputs('2027-03-09', ''), { date: new Date(2027, 2, 9), hasTime: false });
		assert.deepEqual(dueFromInputs('2027-03-09', '14:30'), {
			date: new Date(2027, 2, 9, 14, 30),
			hasTime: true,
		});
	});

	it('is null for a missing or impossible day or time', () => {
		assert.equal(dueFromInputs('', ''), null);
		assert.equal(dueFromInputs('2027-02-31', ''), null);
		assert.equal(dueFromInputs('2027-03-09', '25:00'), null);
		assert.equal(dueFromInputs('2027-03-09', 'noon'), null);
	});
});

describe('dueFromInputs: early years', () => {
	it('keeps a year below 100 instead of reading it as 19xx', () => {
		const due = dueFromInputs('0026-03-01', '');
		assert.equal(due?.date.getFullYear(), 26);
	});
});

describe('dueParts', () => {
	it('has a time only when there is one', () => {
		assert.deepEqual(dueParts({ date: new Date(2027, 2, 9), hasTime: false }), {
			year: 2027,
			month: 3,
			day: 9,
		});
		assert.deepEqual(dueParts({ date: new Date(2027, 2, 9, 7, 5), hasTime: true }), {
			year: 2027,
			month: 3,
			day: 9,
			hour: 7,
			minute: 5,
		});
	});
});
