// Turns Markdown into the HTML subset Apple Notes understands. Pure code, so
// it is tested without macOS. Only what Notes can show is kept: headings,
// lists, emphasis, links, code and quotes. Raw HTML is never passed through.

/**
 * Embedded files, images and PDFs are left out: Notes adds every scripted
 * attachment twice, so only the text is sent.
 */

export function escapeHtml(text: string): string {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** A URL in parentheses may hold one level of parentheses, as in Wikipedia links. */
const paren = (group?: string): string =>
	`\\((${group ? `?<${group}>` : ''}(?:[^()\\n]|\\([^()\\n]*\\))+)\\)`;

const INLINE = new RegExp(
	[
		'\\\\(?<esc>[\\\\`*_{}\\[\\]()#+\\-.!|~=<>])',
		'(?<ticks>`+)(?<code>[\\s\\S]*?[^`])\\k<ticks>(?!`)',
		'!\\[\\[[^\\]\\n]+\\]\\]', // an embed
		`!\\[[^\\]\\n]*\\]${paren()}`, // an image
		'\\[\\[(?<wiki>[^\\]\\n]+)\\]\\]',
		`\\[(?<label>[^\\]\\n]+)\\]${paren('url')}`,
		'\\*\\*\\*(?=\\S)(?<bi>.+?)\\*\\*\\*',
		'\\*\\*(?=\\S)(?<b1>.+?)\\*\\*',
		'__(?=\\S)(?<b2>.+?)__',
		'~~(?=\\S)(?<strike>.+?)~~',
		'==(?=\\S)(?<mark>.+?)==', // a highlight: Notes can't show one, so plain text
		'\\*(?=\\S)(?<i1>.+?)\\*',
		'\\b_(?=\\S)(?<i2>.+?)_\\b',
	].join('|'),
	'g',
);

/** The address in a link's parentheses, without `<>` around it or a title after it. */
function linkTarget(raw: string): string {
	const text = raw.trim();
	const angle = /^<([^>]*)>/.exec(text);
	if (angle) return (angle[1] ?? '').trim();
	return (/^(\S+)(?:\s+["'(].*)?$/.exec(text)?.[1] ?? text).trim();
}

function inline(text: string): string {
	let out = '';
	let last = 0;
	for (const m of text.matchAll(INLINE)) {
		out += escapeHtml(text.slice(last, m.index));
		last = m.index + m[0].length;
		const g = m.groups ?? {};
		if (g.esc !== undefined) {
			out += escapeHtml(g.esc);
		} else if (g.code !== undefined) {
			out += `<tt>${escapeHtml(g.code.replace(/^ (.*) $/, '$1'))}</tt>`;
		} else if (g.wiki !== undefined) {
			// [[Note|alias]] and [[Note#Heading]]: the text, since Notes can't open it.
			const [target = '', alias] = g.wiki.split('|');
			out += escapeHtml(alias ?? target.replace(/#/g, ' > '));
		} else if (g.label !== undefined) {
			const url = linkTarget(g.url ?? '');
			out += /^(https?:\/\/|mailto:)/i.test(url)
				? `<a href="${escapeHtml(url)}">${inline(g.label)}</a>`
				: inline(g.label);
		} else if (g.bi !== undefined) {
			out += `<b><i>${inline(g.bi)}</i></b>`;
		} else if (g.b1 !== undefined || g.b2 !== undefined) {
			out += `<b>${inline(g.b1 ?? g.b2 ?? '')}</b>`;
		} else if (g.strike !== undefined) {
			out += `<strike>${inline(g.strike)}</strike>`;
		} else if (g.mark !== undefined) {
			out += inline(g.mark);
		} else if (g.i1 !== undefined || g.i2 !== undefined) {
			out += `<i>${inline(g.i1 ?? g.i2 ?? '')}</i>`;
		}
		// Anything else matched is an embedded file or picture, which is left out.
	}
	return out + escapeHtml(text.slice(last));
}

const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const FENCE = /^\s*(`{3,}|~{3,})/;
const HEADING = /^(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;

/** A list item's text, with a task box shown as a symbol. */
function itemText(text: string): string {
	return text.replace(/^\[ \]\s+/, '☐ ').replace(/^\[[xX]\]\s+/, '☑ ');
}

function indentOf(spaces: string): number {
	return spaces.replace(/\t/g, '    ').length;
}

function renderList(lines: string[]): string {
	const stack: { indent: number; tag: 'ul' | 'ol' }[] = [];
	let html = '';
	const close = () => {
		const top = stack.pop();
		if (top) html += `</li></${top.tag}>`;
	};
	for (const line of lines) {
		const match = LIST_ITEM.exec(line);
		if (!match) {
			// A line that continues the last item.
			html += `<br>${inline(line.trim())}`;
			continue;
		}
		const indent = indentOf(match[1] ?? '');
		const tag = /\d/.test(match[2] ?? '') ? 'ol' : 'ul';
		const body = inline(itemText(match[3] ?? ''));
		while (stack.length > 0 && (stack[stack.length - 1]?.indent ?? 0) > indent) close();
		const top = stack[stack.length - 1];
		if (top && top.indent === indent && top.tag === tag) {
			html += `</li><li>${body}`;
			continue;
		}
		if (top && top.indent === indent) close();
		stack.push({ indent, tag });
		html += `<${tag}><li>${body}`;
	}
	while (stack.length > 0) close();
	return html;
}

/** The cells of a table row, split at pipes that aren't escaped. */
function cellsOf(row: string): string[] {
	const cells: string[] = [];
	let cell = '';
	for (let i = 0; i < row.length; i++) {
		const ch = row[i] ?? '';
		if (ch === '\\' && row[i + 1] === '|') {
			cell += '|';
			i++;
		} else if (ch === '|') {
			cells.push(cell.trim());
			cell = '';
		} else {
			cell += ch;
		}
	}
	cells.push(cell.trim());
	// The row starts and ends with a pipe, which leaves an empty cell at each end.
	const text = row.trim();
	if (text.startsWith('|')) cells.shift();
	if (text.endsWith('|') && !text.endsWith('\\|')) cells.pop();
	return cells;
}

/** A real Notes table. The first row is bold when a separator row follows it, as in Markdown. */
function renderTable(rows: string[]): string {
	const cells = rows.map(cellsOf);
	const separator = cells[1] ?? [];
	const hasHeader = separator.length > 0 && separator.every((c) => /^:?-+:?$/.test(c));
	const body = cells.filter((_, index) => !(hasHeader && index === 1));
	const width = Math.max(...body.map((row) => row.length));
	const tr = body.map((row, index) => {
		const tds = Array.from({ length: width }, (_, col) => {
			const text = inline(row[col] ?? '');
			return `<td>${hasHeader && index === 0 && text ? `<b>${text}</b>` : text}</td>`;
		});
		return `<tr>${tds.join('')}</tr>`;
	});
	return `<table><tbody>${tr.join('')}</tbody></table>`;
}

function renderBlocks(lines: string[]): string {
	let html = '';
	let i = 0;
	const paragraph: string[] = [];
	const flush = () => {
		if (paragraph.length === 0) return;
		html += `<div>${paragraph.map((l) => inline(l)).join('<br>')}</div>`;
		paragraph.length = 0;
	};

	while (i < lines.length) {
		const line = lines[i] ?? '';

		const fence = FENCE.exec(line);
		if (fence) {
			flush();
			const marker = fence[1] ?? '```';
			const code: string[] = [];
			i++;
			while (i < lines.length && !(lines[i] ?? '').trimStart().startsWith(marker)) {
				code.push(lines[i] ?? '');
				i++;
			}
			i++;
			html += `<div><tt>${code
				.map((l) => escapeHtml(l).replace(/^ +/, (s) => '&nbsp;'.repeat(s.length)) || '')
				.join('<br>')}</tt></div>`;
			continue;
		}

		if (line.trim() === '') {
			flush();
			i++;
			continue;
		}

		const heading = HEADING.exec(line);
		if (heading) {
			flush();
			const level = (heading[1] ?? '#').length;
			const text = inline(heading[2] ?? '');
			// The note's title is the h1, so # becomes a heading and ## a subheading.
			html += level === 1 ? `<h2>${text}</h2>` : level === 2 ? `<h3>${text}</h3>` : `<div><b>${text}</b></div>`;
			i++;
			continue;
		}

		// A rule wins over a list: "- - -" is a rule, as in Markdown.
		if (RULE.test(line)) {
			flush();
			html += '<div>———</div>';
			i++;
			continue;
		}

		if (line.trimStart().startsWith('>')) {
			flush();
			const quote: string[] = [];
			while (i < lines.length && (lines[i] ?? '').trimStart().startsWith('>')) {
				quote.push((lines[i] ?? '').trimStart().replace(/^>\s?/, ''));
				i++;
			}
			html += `<blockquote>${renderBlocks(quote)}</blockquote>`;
			continue;
		}

		if (LIST_ITEM.test(line)) {
			flush();
			const items: string[] = [];
			while (i < lines.length) {
				const next = lines[i] ?? '';
				if (LIST_ITEM.test(next)) items.push(next);
				else if (next.trim() !== '' && /^\s+/.test(next) && items.length > 0) items.push(next);
				else if (next.trim() === '') {
					// Blank lines between items don't end the list, so a numbered list keeps counting.
					let ahead = i;
					while (ahead < lines.length && (lines[ahead] ?? '').trim() === '') ahead++;
					if (!LIST_ITEM.test(lines[ahead] ?? '')) break;
					i = ahead;
					continue;
				}
				else break;
				i++;
			}
			html += renderList(items);
			continue;
		}

		if (line.trimStart().startsWith('|')) {
			flush();
			const rows: string[] = [];
			while (i < lines.length && (lines[i] ?? '').trimStart().startsWith('|')) {
				rows.push(lines[i] ?? '');
				i++;
			}
			html += renderTable(rows);
			continue;
		}

		// An Obsidian comment, %% like this %%, is not shown.
		if (/^\s*%%.*%%\s*$/.test(line)) {
			i++;
			continue;
		}

		paragraph.push(line);
		i++;
	}
	flush();
	return html;
}

/** Converts Markdown to the HTML body of a note. */
export function markdownToHtml(markdown: string): string {
	return renderBlocks(markdown.replace(/\r\n?/g, '\n').split('\n'));
}
