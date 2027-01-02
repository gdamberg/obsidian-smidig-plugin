import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatDate } from './format';

describe('formatDate', () => {
	const date = new Date(2027, 0, 2);
	it('uses the given moment format', () => {
		assert.equal(formatDate(date, 'DD.MM.YYYY'), '02.01.2027');
		assert.equal(formatDate(date, '[week] W'), 'week 53');
	});
	it('falls back to YYYY-MM-DD when empty', () => {
		assert.equal(formatDate(date, ''), '2027-01-02');
		assert.equal(formatDate(date, '   '), '2027-01-02');
	});
	it('uses local time, never UTC', () => {
		assert.equal(formatDate(new Date(2027, 0, 1, 0, 30), 'YYYY-MM-DD'), '2027-01-01');
	});
});
