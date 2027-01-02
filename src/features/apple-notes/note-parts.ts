import { frontmatterEnd } from '../../core/trigger/context';

// What goes into a new Apple Note from a selection or a whole note. Pure, so it is tested.

const MARKER = /^\s*(?:(?:[-*+]|\d{1,2}[.)])\s+(?:\[[ xX]\]\s+)?|>+\s*|#{1,6}\s+)/;

export interface NoteParts {
	title: string;
	/** Markdown. */
	body: string;
}

/**
 * From selected text: the first line, without a list, task, quote or heading
 * marker, is the title, and the other lines are the body.
 */
export function partsFromSelection(selection: string): NoteParts {
	const lines = selection.replace(/\r\n?/g, '\n').split('\n');
	const at = lines.findIndex((line) => line.trim() !== '');
	if (at < 0) return { title: '', body: '' };
	return {
		title: (lines[at] ?? '').replace(MARKER, '').trim(),
		body: lines.slice(at + 1).join('\n').trim(),
	};
}

/** From a whole note: its name is the title and its text, without the properties, is the body. */
export function partsFromNote(name: string, content: string): NoteParts {
	const lines = content.replace(/\r\n?/g, '\n').split('\n');
	const end = frontmatterEnd(lines);
	const body = lines.slice(end + 1).join('\n').trim();
	// A first heading that repeats the title would show it twice.
	const first = /^#\s+(.*?)\s*#*\s*(?:\n|$)/.exec(body);
	const repeats = first && (first[1] ?? '').trim().toLowerCase() === name.trim().toLowerCase();
	return { title: name, body: repeats && first ? body.slice(first[0].length).trim() : body };
}
