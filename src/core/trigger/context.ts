// Where in a note a trigger may fire. Pure functions over the note's lines,
// so they can be unit tested without Obsidian.

const FENCE = /^\s*(`{3,}|~{3,})(.*)$/;

/** Index of the frontmatter's closing `---`, or -1 if the note has none. */
export function frontmatterEnd(lines: readonly string[]): number {
	if (lines[0]?.trimEnd() !== '---') return -1;
	for (let i = 1; i < lines.length; i++) {
		const text = lines[i]?.trimEnd();
		if (text === '---') return i;
	}
	return -1;
}

/** Whether a line is part of the frontmatter, delimiters included. */
export function isInsideFrontmatter(
	lines: readonly string[],
	line: number,
): boolean {
	const end = frontmatterEnd(lines);
	return end >= 0 && line <= end;
}

/**
 * Whether a line is in a fenced code block, or is a fence line itself.
 * An unclosed fence runs to the end of the note, as in Markdown.
 * `from` is the first line to scan (skip the frontmatter).
 */
export function isInsideCodeBlock(
	lines: readonly string[],
	line: number,
	from = 0,
): boolean {
	let open: { char: string; length: number } | null = null;
	for (let i = from; i <= line; i++) {
		const match = FENCE.exec(lines[i] ?? '');
		const run = match?.[1];
		const rest = match?.[2] ?? '';
		if (!run) {
			continue;
		}
		if (!open) {
			// A backtick fence's info string can't contain a backtick.
			if (run.startsWith('`') && rest.includes('`')) continue;
			open = { char: run.charAt(0), length: run.length };
			if (i === line) return true;
		} else if (
			run.charAt(0) === open.char &&
			run.length >= open.length &&
			rest.trim() === ''
		) {
			open = null;
			if (i === line) return true;
		}
	}
	return open !== null;
}

/**
 * Whether the cursor is inside inline code on its line. A run of N backticks
 * opens code that a later run of exactly N closes. An opener with no closer
 * counts as open, since the user is most likely still typing the code.
 */
export function isInsideInlineCode(lineText: string, ch: number): boolean {
	const runs = [...lineText.matchAll(/`+/g)];
	for (let i = 0; i < runs.length; i++) {
		const open = runs[i];
		if (!open) continue;
		const openEnd = open.index + open[0].length;
		if (openEnd > ch) return false;
		const closeIndex = runs.findIndex(
			(r, j) => j > i && r[0].length === open[0].length,
		);
		const close = runs[closeIndex];
		if (!close) return true;
		if (ch <= close.index) return true;
		i = closeIndex;
	}
	return false;
}

/** Whether a trigger may fire at this position: not in code or frontmatter. */
export function canTriggerAt(
	lines: readonly string[],
	line: number,
	ch: number,
): boolean {
	if (isInsideFrontmatter(lines, line)) return false;
	const end = frontmatterEnd(lines);
	if (isInsideCodeBlock(lines, line, end + 1)) return false;
	return !isInsideInlineCode(lines[line] ?? '', ch);
}
