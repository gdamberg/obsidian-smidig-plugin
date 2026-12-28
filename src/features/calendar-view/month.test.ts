import assert from 'node:assert/strict';
import { moment } from 'obsidian';
import { describe, it } from 'node:test';
import { firstDayNumber, monthGrid, weekdayNames } from './month';

describe('monthGrid', () => {
	const december = moment('2026-12-15');

	it('is always six weeks', () => {
		for (const month of ['2026-02', '2026-12', '2027-05']) {
			assert.equal(monthGrid(moment(month), 1).length, 42);
		}
	});

	it('starts on the first day of the week, on or before the first of the month', () => {
		// 1 December 2026 is a Tuesday.
		const monday = monthGrid(december, 1)[0];
		assert.equal(monday?.format('YYYY-MM-DD'), '2026-11-30');
		const sunday = monthGrid(december, 0)[0];
		assert.equal(sunday?.format('YYYY-MM-DD'), '2026-11-29');
	});

	it('starts on the first of the month when that is the first day of the week', () => {
		assert.equal(monthGrid(december, 2)[0]?.format('YYYY-MM-DD'), '2026-12-01');
	});

	it('runs on day by day', () => {
		const grid = monthGrid(december, 1);
		assert.equal(grid[41]?.format('YYYY-MM-DD'), '2027-01-10');
		for (let i = 1; i < grid.length; i++) {
			assert.equal(grid[i]?.diff(grid[i - 1], 'days'), 1);
		}
	});

	it('does not change the month it is given', () => {
		const month = moment('2026-12-15');
		monthGrid(month, 1);
		assert.equal(month.format('YYYY-MM-DD'), '2026-12-15');
	});
});

describe('firstDayNumber', () => {
	it('maps the settings to day numbers, where 0 is Sunday', () => {
		assert.equal(firstDayNumber('monday'), 1);
		assert.equal(firstDayNumber('sunday'), 0);
		assert.equal(firstDayNumber('saturday'), 6);
	});

	it('follows the language for the system default', () => {
		moment.locale('en');
		assert.equal(firstDayNumber('locale'), 0);
		moment.updateLocale('en', { week: { dow: 1, doy: 4 } });
		try {
			assert.equal(firstDayNumber('locale'), 1);
		} finally {
			moment.updateLocale('en', { week: { dow: 0, doy: 6 } });
		}
	});
});

describe('weekdayNames', () => {
	it('lists seven short names, starting with the first day', () => {
		moment.locale('en');
		assert.deepEqual(weekdayNames(1), ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']);
		assert.deepEqual(weekdayNames(0), ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']);
		assert.deepEqual(weekdayNames(6)[0], 'Sa');
	});
});
