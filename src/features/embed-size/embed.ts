// Finds image and PDF embeds in a line and rewrites their size. Pure text
// work, so it is tested without Obsidian.
//
// Images are sized by width in the link text: ![[a.png|300]] or ![alt|300](a.png).
// PDFs are sized by a height parameter: ![[a.pdf#height=400]].

import { isInsideInlineCode } from '../../core/trigger/context';

export type EmbedKind = 'image' | 'pdf';

export interface Embed {
	/** Offsets in the line; `end` is just after the closing bracket. */
	start: number;
	end: number;
	text: string;
	/** Null for an embed that can't be sized, such as another note. */
	kind: EmbedKind | null;
}

const IMAGES = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif']);
const WIKI = /!\[\[([^\]\n]*)\]\]/g;
// The path may hold one level of parentheses, as in photo (1).png.
const MARKDOWN = /!\[([^\]\n]*)\]\(((?:[^()\n]|\([^()\n]*\))*)\)/g;
const MARKDOWN_ONE = new RegExp(`^${MARKDOWN.source}$`);
const SIZE = /^\d+(x\d+)?$/;

function kindOf(target: string): EmbedKind | null {
	const path = (target.split('#')[0] ?? '').split('?')[0] ?? '';
	const ext = path.includes('.') ? (path.split('.').pop() ?? '').toLowerCase() : '';
	if (ext === 'pdf') return 'pdf';
	return IMAGES.has(ext) ? 'image' : null;
}

/** Every embed in the line, in order. Code and an escaped `\![` don't count. */
export function findEmbeds(line: string): Embed[] {
	const found: Embed[] = [];
	const counts = (start: number) =>
		line[start - 1] !== '\\' && !isInsideInlineCode(line, start + 1);
	for (const match of line.matchAll(WIKI)) {
		if (!counts(match.index)) continue;
		const target = (match[1] ?? '').split('|')[0] ?? '';
		found.push({
			start: match.index,
			end: match.index + match[0].length,
			text: match[0],
			kind: kindOf(target.trim()),
		});
	}
	for (const match of line.matchAll(MARKDOWN)) {
		if (!counts(match.index)) continue;
		found.push({
			start: match.index,
			end: match.index + match[0].length,
			text: match[0],
			kind: kindOf(pathOf(match[2] ?? '').core),
		});
	}
	return found.sort((a, b) => a.start - b.start);
}

/** The embed the cursor is in or right next to, or null. */
export function embedAt(line: string, ch: number): Embed | null {
	const embeds = findEmbeds(line).filter((e) => e.start <= ch && ch <= e.end);
	// Between two embeds that touch, the one the cursor is inside wins.
	return embeds.find((e) => ch < e.end) ?? embeds[0] ?? null;
}

/** The link path of a markdown embed, without a title or angle brackets. */
function pathOf(raw: string): { core: string; rest: string; angled: boolean } {
	const trimmed = raw.trim();
	if (trimmed.startsWith('<')) {
		const close = trimmed.indexOf('>');
		if (close > 0) {
			return { core: trimmed.slice(1, close), rest: trimmed.slice(close + 1), angled: true };
		}
	}
	// Only a quoted title ends the path, so a path may hold spaces.
	const title = trimmed.search(/\s+["']/);
	return title < 0
		? { core: trimmed, rest: '', angled: false }
		: { core: trimmed.slice(0, title), rest: trimmed.slice(title), angled: false };
}

/** Puts `size` as the last `|` part: replaces a size there, or adds one. */
function withWidth(parts: string[], size: number): string[] {
	const last = parts[parts.length - 1]?.trim() ?? '';
	if (parts.length > 1 && SIZE.test(last)) return [...parts.slice(0, -1), String(size)];
	return [...parts, String(size)];
}

/** Sets or adds `height=` in the parameters after `#`, keeping the others. */
function withHeight(target: string, size: number): string {
	const hash = target.indexOf('#');
	if (hash < 0) return `${target}#height=${size}`;
	const params = target.slice(hash + 1).split('&');
	const at = params.findIndex((p) => p.trim().toLowerCase().startsWith('height='));
	if (at >= 0) params[at] = `height=${size}`;
	else params.push(`height=${size}`);
	return `${target.slice(0, hash)}#${params.join('&')}`;
}

/**
 * The embed's text with a new size: a width in pixels for an image, a height
 * for a PDF. Returns null if the embed can't be sized.
 */
export function withSize(embed: Embed, size: number): string | null {
	if (!embed.kind) return null;
	if (embed.text.startsWith('![[')) {
		const [target = '', ...rest] = embed.text.slice(3, -2).split('|');
		if (embed.kind === 'pdf') return `![[${[withHeight(target, size), ...rest].join('|')}]]`;
		return `![[${withWidth([target, ...rest], size).join('|')}]]`;
	}
	const match = MARKDOWN_ONE.exec(embed.text);
	if (!match) return null;
	const alt = match[1] ?? '';
	const { core, rest, angled } = pathOf(match[2] ?? '');
	if (embed.kind === 'pdf') {
		const link = withHeight(core, size);
		return `![${alt}](${angled ? `<${link}>` : link}${rest})`;
	}
	return `![${withWidth(alt.split('|'), size).join('|')}](${match[2] ?? ''})`;
}

/** The width in a `|` list, if its last part is a size. */
function widthIn(parts: string[]): number | null {
	const last = parts[parts.length - 1]?.trim() ?? '';
	return parts.length > 1 && SIZE.test(last) ? Number.parseInt(last, 10) : null;
}

function heightIn(target: string): number | null {
	const hash = target.indexOf('#');
	if (hash < 0) return null;
	for (const param of target.slice(hash + 1).split('&')) {
		const [key, value] = param.split('=');
		if (key?.trim().toLowerCase() === 'height' && /^\d+$/.test(value?.trim() ?? '')) {
			return Number.parseInt(value ?? '', 10);
		}
	}
	return null;
}

/** The size written in the embed now: a width for an image, a height for a PDF. */
export function sizeOf(embed: Embed): number | null {
	if (!embed.kind) return null;
	if (embed.text.startsWith('![[')) {
		const [target = '', ...rest] = embed.text.slice(3, -2).split('|');
		return embed.kind === 'pdf' ? heightIn(target) : widthIn([target, ...rest]);
	}
	const match = MARKDOWN_ONE.exec(embed.text);
	if (!match) return null;
	return embed.kind === 'pdf'
		? heightIn(pathOf(match[2] ?? '').core)
		: widthIn((match[1] ?? '').split('|'));
}

/** A positive whole number from a setting, or the fallback. */
export function parseSize(value: unknown, fallback: number): number {
	const n = typeof value === 'string' ? Number(value.trim()) : Number(value);
	return Number.isInteger(n) && n >= 20 && n <= 10000 ? n : fallback;
}
