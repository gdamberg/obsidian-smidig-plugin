/**
 * Measures how long things take, for finding what is slow in a big vault.
 * Nothing is measured until the Performance timing feature switches it on, so
 * `timed` costs one flag check while it is off.
 */

const MAX_SAMPLES = 1000;

interface Series {
	count: number;
	total: number;
	max: number;
	/** The most recent measurements, in milliseconds. */
	samples: number[];
}

export interface TimingRow {
	label: string;
	count: number;
	/** Milliseconds, like every number below. */
	average: number;
	p95: number;
	max: number;
	total: number;
}

const series = new Map<string, Series>();
let enabled = false;
let log: (line: string) => void = (line) => console.debug(line);

export function setTimingEnabled(on: boolean): void {
	enabled = on;
}

export function isTimingEnabled(): boolean {
	return enabled;
}

/** Where each measurement is written. Defaults to the developer console. */
export function setTimingLog(write: ((line: string) => void) | null): void {
	log = write ?? ((line) => console.debug(line));
}

function record(label: string, ms: number, detail: string | undefined): void {
	let entry = series.get(label);
	if (!entry) {
		entry = { count: 0, total: 0, max: 0, samples: [] };
		series.set(label, entry);
	}
	entry.count++;
	entry.total += ms;
	entry.max = Math.max(entry.max, ms);
	entry.samples.push(ms);
	if (entry.samples.length > MAX_SAMPLES) entry.samples.shift();
	log(`Smidig timing: ${label}: ${ms.toFixed(1)} ms${detail ? ` (${detail})` : ''}`);
}

/**
 * Runs `fn` and, while timing is on, records how long it took. `detail` adds
 * a note to the log line, such as how many notes were handled. It runs only
 * while timing is on, and its own time isn't counted. A function that throws
 * isn't recorded.
 */
export function timed<T>(
	label: string,
	fn: () => T,
	detail?: (result: T) => string,
): T {
	if (!enabled) return fn();
	const start = performance.now();
	const result = fn();
	const ms = performance.now() - start;
	record(label, ms, detail?.(result));
	return result;
}

/** Like `timed`, for a function that returns a promise. */
export async function timedAsync<T>(
	label: string,
	fn: () => Promise<T>,
	detail?: (result: T) => string,
): Promise<T> {
	if (!enabled) return fn();
	const start = performance.now();
	const result = await fn();
	const ms = performance.now() - start;
	record(label, ms, detail?.(result));
	return result;
}

const round = (n: number) => Math.round(n * 10) / 10;

/** One row per label, in alphabetical order. The 95th percentile is of the most recent 1000 measurements. */
export function timingReport(): TimingRow[] {
	return [...series.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([label, s]) => {
			const sorted = [...s.samples].sort((a, b) => a - b);
			const p95 = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] ?? 0;
			return {
				label,
				count: s.count,
				average: round(s.total / s.count),
				p95: round(p95),
				max: round(s.max),
				total: round(s.total),
			};
		});
}

/**
 * Writes the report as an aligned table, one line per label, through the same
 * log as the single measurements. Returns how many labels there were.
 */
export function writeTimingReport(): number {
	const rows = timingReport();
	if (rows.length === 0) return 0;
	const width = Math.max(5, ...rows.map((r) => r.label.length));
	const columns = (label: string, ...values: (string | number)[]) =>
		`${label.padEnd(width)}  ${values.map((v) => String(v).padStart(8)).join(' ')}`;
	log('Smidig timings (milliseconds)');
	log(columns('label', 'count', 'average', 'p95', 'max', 'total'));
	for (const r of rows) log(columns(r.label, r.count, r.average, r.p95, r.max, r.total));
	return rows.length;
}

export function resetTimings(): void {
	series.clear();
}
