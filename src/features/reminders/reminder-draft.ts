// What to put in a new reminder from selected text. Pure, so it is tested.

// A list number has one or two digits, so "2025. Renew passport" keeps its year.
const MARKER = /^\s*(?:(?:[-*+]|\d{1,2}[.)])\s+(?:\[[ xX]\]\s+)?|>+\s*|#{1,6}\s+)/;
const MAX_TITLE = 120;

export interface ReminderText {
	title: string;
	/** The rest of the selection, or the whole first line if it was cut. */
	notes: string;
}

/**
 * The title is the first line of the selection, without a list, task, quote
 * or heading marker. The other lines become the notes. A very long first line
 * is cut at a word, and the full line goes to the notes.
 */
export function splitSelection(selection: string): ReminderText {
	const lines = selection.replace(/\r\n?/g, '\n').split('\n');
	const at = lines.findIndex((line) => line.trim() !== '');
	if (at < 0) return { title: '', notes: '' };

	const first = (lines[at] ?? '').replace(MARKER, '').trim();
	const rest = lines.slice(at + 1).join('\n').trim();
	if (first.length <= MAX_TITLE) return { title: first, notes: rest };

	const cut = first.slice(0, MAX_TITLE);
	const space = cut.lastIndexOf(' ');
	const title = `${(space > MAX_TITLE / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
	return { title, notes: rest ? `${first}\n${rest}` : first };
}

/** A link that opens the note in Obsidian. The vault and the path are encoded. */
export function noteLink(vault: string, path: string): string {
	const file = path.replace(/\.md$/i, '');
	return `obsidian://open?vault=${encodeURIComponent(vault)}&file=${encodeURIComponent(file)}`;
}

/**
 * The notes field: the selection's remaining text, then where it came from and
 * the link back to the note. The link is plain text, so Reminders shows it and
 * makes it selectable even where it hides the link field.
 */
export function notesWithSource(notes: string, noteName: string, url: string): string {
	const source = `From the note: ${noteName}\n${url}`;
	return notes ? `${notes}\n\n${source}` : source;
}
