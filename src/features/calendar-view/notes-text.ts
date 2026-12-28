const HTML_TAG =
	/<\/?(?:br|p|div|span|a|b|i|u|em|strong|ul|ol|li|h[1-6]|table|tr|td|html|body|font)\b[^>]*>/i;
const ENTITIES: Record<string, string> = {
	'&amp;': '&',
	'&lt;': '<',
	'&gt;': '>',
	'&quot;': '"',
	'&#39;': "'",
	'&nbsp;': ' ',
};

/** The notes of an event as plain text. Some calendars store them as HTML. */
export function plainNotes(notes: string): string {
	if (!HTML_TAG.test(notes)) return notes.trim();
	return notes
		.replace(/<br\s*\/?>|<\/(p|div|li|h[1-6])>/gi, '\n')
		.replace(new RegExp(HTML_TAG.source, 'gi'), '')
		.replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (m) => ENTITIES[m] ?? m)
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

/** Cuts text into plain pieces and web links. */
export function splitLinks(text: string): { text: string; url?: string }[] {
	const parts: { text: string; url?: string }[] = [];
	let last = 0;
	for (const m of text.matchAll(/https?:\/\/[^\s<>"')]+/g)) {
		const at = m.index ?? 0;
		if (at > last) parts.push({ text: text.slice(last, at) });
		parts.push({ text: m[0], url: m[0] });
		last = at + m[0].length;
	}
	if (last < text.length) parts.push({ text: text.slice(last) });
	return parts;
}
