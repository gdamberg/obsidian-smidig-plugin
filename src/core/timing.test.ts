import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
	isTimingEnabled,
	resetTimings,
	setTimingEnabled,
	setTimingLog,
	timed,
	timedAsync,
	timingReport,
	writeTimingReport,
} from './timing';

let lines: string[] = [];

beforeEach(() => {
	lines = [];
	resetTimings();
	setTimingLog((line) => lines.push(line));
});

afterEach(() => {
	setTimingEnabled(false);
	setTimingLog(null);
	resetTimings();
});

/** Blocks for about `ms` milliseconds. */
function busy(ms: number): void {
	const end = performance.now() + ms;
	while (performance.now() < end) {
		// Waiting.
	}
}

describe('while timing is off', () => {
	it('runs the function and returns its result', () => {
		assert.equal(timed('a', () => 42), 42);
	});

	it('records and logs nothing, and never builds the detail', () => {
		let detailCalls = 0;
		timed('a', () => 1, () => String(++detailCalls));
		assert.equal(detailCalls, 0);
		assert.deepEqual(timingReport(), []);
		assert.deepEqual(lines, []);
	});

	it('does the same for async functions', async () => {
		assert.equal(await timedAsync('a', () => Promise.resolve('x')), 'x');
		assert.deepEqual(timingReport(), []);
	});
});

describe('while timing is on', () => {
	beforeEach(() => setTimingEnabled(true));

	it('can be switched on and off', () => {
		assert.equal(isTimingEnabled(), true);
		setTimingEnabled(false);
		assert.equal(isTimingEnabled(), false);
	});

	it('returns the result and records how long it took', () => {
		const result = timed('work', () => {
			busy(5);
			return 'done';
		});
		assert.equal(result, 'done');
		const [row] = timingReport();
		assert.equal(row?.label, 'work');
		assert.equal(row?.count, 1);
		assert.ok((row?.total ?? 0) >= 4, `expected at least 4 ms, got ${row?.total}`);
	});

	it('logs a line with the label, the time and the detail', () => {
		timed('build', () => [1, 2, 3], (list) => `${list.length} notes`);
		assert.equal(lines.length, 1);
		assert.match(lines[0] ?? '', /^Smidig timing: build: \d+\.\d ms \(3 notes\)$/);
	});

	it('leaves out the brackets when there is no detail', () => {
		timed('plain', () => 1);
		assert.match(lines[0] ?? '', /^Smidig timing: plain: \d+\.\d ms$/);
	});

	it('does not count the time the detail takes', () => {
		timed('quick', () => 1, () => {
			busy(20);
			return 'slow detail';
		});
		assert.ok((timingReport()[0]?.total ?? 99) < 10);
	});

	it('measures async functions, including the wait', async () => {
		const result = await timedAsync('wait', async () => {
			await new Promise((resolve) => setTimeout(resolve, 10));
			return 7;
		});
		assert.equal(result, 7);
		assert.ok((timingReport()[0]?.total ?? 0) >= 8);
	});

	it('does not record a function that throws, and passes the error on', () => {
		assert.throws(() => timed('bad', () => {
			throw new Error('boom');
		}), /boom/);
		assert.deepEqual(timingReport(), []);
	});

	it('counts each label on its own, in alphabetical order', () => {
		timed('b', () => 1);
		timed('a', () => 1);
		timed('a', () => 1);
		const report = timingReport();
		assert.deepEqual(report.map((r) => [r.label, r.count]), [['a', 2], ['b', 1]]);
	});

	it('reports the average, the 95th percentile and the largest time', () => {
		for (const ms of [1, 1, 1, 1, 1, 1, 1, 1, 1, 30]) timed('mix', () => busy(ms));
		const [row] = timingReport();
		assert.equal(row?.count, 10);
		assert.ok((row?.max ?? 0) >= 29);
		assert.ok((row?.p95 ?? 0) >= 29, 'with 10 samples the 95th percentile is the largest');
		assert.ok((row?.average ?? 0) < (row?.max ?? 0));
	});

	it('keeps only the most recent measurements for the percentile', () => {
		for (let i = 0; i < 1100; i++) timed('many', () => 1);
		const [row] = timingReport();
		assert.equal(row?.count, 1100);
	});

	it('writes the report as aligned lines', () => {
		timed('note list: build list', () => 1);
		timed('note list: build list', () => 1);
		timed('b', () => 1);
		lines = [];
		assert.equal(writeTimingReport(), 2);
		assert.equal(lines.length, 4);
		assert.equal(lines[0], 'Smidig timings (milliseconds)');
		assert.match(lines[1] ?? '', /^label +count +average +p95 +max +total$/);
		assert.match(lines[2] ?? '', /^b +1 /);
		assert.match(lines[3] ?? '', /^note list: build list +2 /);
		// Every column has a fixed width, so the lines are equally long.
		assert.equal(lines[1]?.length, lines[2]?.length);
		assert.equal(lines[2]?.length, lines[3]?.length);
	});

	it('writes nothing when there are no timings', () => {
		assert.equal(writeTimingReport(), 0);
		assert.deepEqual(lines, []);
	});

	it('forgets everything when reset', () => {
		timed('a', () => 1);
		resetTimings();
		assert.deepEqual(timingReport(), []);
	});
});
