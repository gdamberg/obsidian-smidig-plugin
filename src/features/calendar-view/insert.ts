import type { Entry } from './entry';

export interface InsertOptions {
	/** Name of the section the entries go under. Empty: no section. */
	heading: string;
	/** Level of that heading when it has to be created (1 to 6). */
	level: number;
	placement: 'top' | 'end';
	/** Put each entry before the first later one that is already there. */
	orderByTime: boolean;
}

const HEADING = /^(#{1,6})\s+(.*?)\s*$/;
/** An entry heading that starts with a time, like "### 10:30 Standup". */
const TIMED_HEADING = /^#{1,6}\s+(\d{1,2}):(\d{2})\b/;

function afterFrontmatter(lines: string[]): number {
	if (lines[0]?.trim() !== '---') return 0;
	const close = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
	return close === -1 ? 0 : close + 1;
}

/** Where the entries may go: [start, end) of the section, or of the whole note. */
function region(lines: string[], options: InsertOptions): { start: number; end: number } | null {
	if (!options.heading) return { start: afterFrontmatter(lines), end: lines.length };

	const at = lines.findIndex((l) => HEADING.exec(l)?.[2] === options.heading);
	if (at === -1) return null;
	const level = HEADING.exec(lines[at] ?? '')?.[1]?.length ?? options.level;
	let end = lines.length;
	for (let i = at + 1; i < lines.length; i++) {
		const hashes = HEADING.exec(lines[i] ?? '')?.[1]?.length;
		if (hashes !== undefined && hashes <= level) {
			end = i;
			break;
		}
	}
	return { start: at + 1, end };
}

/** Index after the last line with text in [start, end). */
function endOfContent(lines: string[], start: number, end: number): number {
	let i = end;
	while (i > start && (lines[i - 1] ?? '').trim() === '') i--;
	return i;
}

function pickIndex(
	lines: string[],
	entry: Entry,
	area: { start: number; end: number },
	options: InsertOptions,
): number {
	if (options.orderByTime) {
		for (let i = area.start; i < area.end; i++) {
			const m = TIMED_HEADING.exec(lines[i] ?? '');
			if (m && Number(m[1]) * 60 + Number(m[2]) > entry.minutes) return i;
		}
		// Every existing entry is earlier: this one goes after the last of them.
		const hasTimed = lines
			.slice(area.start, area.end)
			.some((l) => TIMED_HEADING.test(l));
		if (hasTimed && entry.minutes >= 0) return endOfContent(lines, area.start, area.end);
	}
	if (options.placement === 'top') {
		return area.start + ((lines[area.start] ?? 'x').trim() === '' ? 1 : 0);
	}
	return endOfContent(lines, area.start, area.end);
}

/** Adds one entry to the note text. */
export function insertEntry(content: string, entry: Entry, options: InsertOptions): string {
	const lines = content.split('\n');
	const area = region(lines, options);

	if (!area) {
		// No such section yet: create it at the end of the note.
		const end = endOfContent(lines, 0, lines.length);
		const block = [`${'#'.repeat(options.level)} ${options.heading}`, '', ...entry.text.split('\n')];
		lines.splice(end, lines.length - end, ...(end > 0 ? [''] : []), ...block, '');
		return lines.join('\n');
	}

	const at = pickIndex(lines, entry, area, options);
	const block = entry.text.split('\n');
	const before = at > 0 && (lines[at - 1] ?? '').trim() !== '' ? [''] : [];
	const after = at < lines.length && (lines[at] ?? '').trim() !== '' ? [''] : [];
	lines.splice(at, 0, ...before, ...block, ...after);
	return lines.join('\n');
}
