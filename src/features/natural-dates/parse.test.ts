import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatDate } from './format';
import { resolveDate } from './parse';

// Friday 1 January 2027, local time.
const REF = new Date(2027, 0, 1, 12, 0);
const iso = (q: string, ref = REF) => {
	const d = resolveDate(q, ref);
	return d && formatDate(d, 'YYYY-MM-DD');
};

describe('resolveDate', () => {
	it('resolves today, tomorrow and yesterday', () => {
		assert.equal(iso('today'), '2027-01-01');
		assert.equal(iso('tomorrow'), '2027-01-02');
		assert.equal(iso('yesterday'), '2026-12-31');
	});
	it('handles multi-word input', () => {
		assert.equal(iso('next friday'), '2027-01-08');
		assert.equal(iso('in 3 days'), '2027-01-04');
		assert.equal(iso('  next friday  '), '2027-01-08');
	});
	it('prefers the future for ambiguous dates', () => {
		assert.equal(iso('monday'), '2027-01-04');
		assert.equal(iso('friday'), '2027-01-01');
		assert.equal(iso('friday', new Date(2027, 0, 2)), '2027-01-08');
		assert.equal(iso('march 3'), '2027-03-03');
		assert.equal(iso('january 1', new Date(2027, 0, 2)), '2028-01-01');
	});
	it('keeps the local day just after midnight', () => {
		assert.equal(iso('today', new Date(2027, 0, 1, 0, 5)), '2027-01-01');
		assert.equal(iso('today', new Date(2027, 0, 1, 23, 55)), '2027-01-01');
	});
	it('drops the time of day', () => {
		assert.equal(iso('tomorrow 3pm'), '2027-01-02');
	});
	it('reads dates with a comma', () => {
		assert.equal(iso('march 3, 2027'), '2027-03-03');
	});
	it('rejects text that is not only a date', () => {
		assert.equal(resolveDate('today is busy', REF), null);
		assert.equal(resolveDate('foo', REF), null);
		assert.equal(resolveDate('  ', REF), null);
	});
});
