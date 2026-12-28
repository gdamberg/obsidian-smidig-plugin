const FRONTMATTER = /^---\r?\n(?:---|[\s\S]*?\r?\n---)[ \t]*(\r?\n|$)/;
const MAX_LENGTH = 280;

/** Strips the Markdown that would only be noise in a two-line preview. */
function plain(line: string): string {
	return line
		.replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, '')
		.replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/^\s*>+\s?/, '')
		.replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?/, '')
		.replace(/(\*\*|__|~~|==|%%|`)/g, '')
		.replace(/(^|\W)[*_]+|[*_]+(?=\W|$)/g, '$1')
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * The note's first meaningful text: no properties, headings, rules, code
 * fences or lines that only embed something. Consecutive lines are joined,
 * and the view clips the result to two lines.
 */
export function previewOf(content: string): string {
	const lines = content.replace(FRONTMATTER, '').split(/\r?\n/);
	const out: string[] = [];
	let length = 0;
	let fenced = false;
	for (const raw of lines) {
		const line = raw.trim();
		if (/^(```|~~~)/.test(line)) {
			// A code block ends the paragraph before it, and is never shown.
			if (out.length > 0) break;
			fenced = !fenced;
			continue;
		}
		const skip =
			fenced ||
			/^#{1,6}\s/.test(line) ||
			/^([-*_]\s*){3,}$/.test(line) ||
			/^\|?[\s:|-]+\|?$/.test(line);
		// A heading, rule or table inside a paragraph ends it, like a blank line.
		if (skip && out.length > 0) break;
		const text = skip ? '' : plain(line);
		if (!text) {
			if (out.length > 0) break;
			continue;
		}
		out.push(text);
		length += text.length + 1;
		if (length >= MAX_LENGTH) break;
	}
	return out.join(' ').slice(0, MAX_LENGTH);
}
