import { moment } from 'obsidian';

export interface ExpandContext {
	now: Date;
	/** The open note's name without extension, or empty. */
	title: string;
	/** Moment format for {{date}}. */
	dateFormat: string;
	/** Moment format for {{time}}. */
	timeFormat: string;
}

export const DEFAULT_DATE_FORMAT = 'YYYY-MM-DD';
export const DEFAULT_TIME_FORMAT = 'HH:mm';

export interface Expanded {
	text: string;
	/** Offset of `$0` in `text`, or null if the snippet has none. */
	cursor: number | null;
}

const TOKEN = /\{\{(date|time|title)\}\}|\$0/g;

/**
 * Fills in a snippet: {{date}}, {{time}} and {{title}}, and `$0` for where
 * the cursor ends up. One pass over the template, so inserted values (a note
 * title with "$0" in it) are never expanded again. Plain text only.
 */
export function expand(template: string, ctx: ExpandContext): Expanded {
	const { now } = ctx;
	let text = '';
	let last = 0;
	let cursor: number | null = null;

	for (const match of template.matchAll(TOKEN)) {
		text += template.slice(last, match.index);
		last = match.index + match[0].length;
		switch (match[1]) {
			case 'date':
				text += moment(now).format(ctx.dateFormat.trim() || DEFAULT_DATE_FORMAT);
				break;
			case 'time':
				text += moment(now).format(ctx.timeFormat.trim() || DEFAULT_TIME_FORMAT);
				break;
			case 'title':
				text += ctx.title;
				break;
			default:
				// The first $0 sets the cursor. Later ones are removed.
				cursor ??= text.length;
		}
	}
	text += template.slice(last);
	return { text, cursor };
}
