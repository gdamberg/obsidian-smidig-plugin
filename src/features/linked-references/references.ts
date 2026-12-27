import { App, getLinkpath, TFile } from 'obsidian';

export type SortOrder =
	| 'modified-newest'
	| 'modified-oldest'
	| 'name-az'
	| 'name-za';

function compare(order: SortOrder): (a: TFile, b: TFile) => number {
	const byName = (a: TFile, b: TFile) => a.path.localeCompare(b.path);
	switch (order) {
		case 'modified-oldest':
			return (a, b) => a.stat.mtime - b.stat.mtime || byName(a, b);
		case 'name-az':
			return byName;
		case 'name-za':
			return (a, b) => byName(b, a);
		default:
			return (a, b) => b.stat.mtime - a.stat.mtime || byName(a, b);
	}
}

/** One piece of a note that links to the open note. */
export interface ReferenceBlock {
	/** Zero-based line where the block starts. */
	line: number;
	text: string;
}

/** The blocks of one note that link to the open note. */
export interface SourceReferences {
	source: TFile;
	blocks: ReferenceBlock[];
}

/**
 * The last line of a block that starts on `line`: the line before the next
 * empty line, or the end of the note. Empty lines inside a code block don't
 * count. A list without empty lines in it is one block.
 */
export function blockEnd(
	lines: string[],
	line: number,
	inCode: (line: number) => boolean = () => false,
): number {
	let end = Math.min(line, lines.length - 1);
	while (
		end < lines.length - 1 &&
		((lines[end + 1] ?? '').trim() !== '' || inCode(end + 1))
	) {
		end++;
	}
	return end;
}

/** Removes the indent of the first line from all lines, so a nested bullet isn't read as code. */
export function dedent(lines: string[]): string[] {
	const indent = /^\s*/.exec(lines[0] ?? '')?.[0] ?? '';
	return lines.map((l) =>
		l.startsWith(indent) ? l.slice(indent.length) : l.trimStart(),
	);
}

/** Every note that links to `file`, with the paragraphs that contain the links. */
export async function collectReferences(
	app: App,
	file: TFile,
	order: SortOrder,
): Promise<SourceReferences[]> {
	const { metadataCache, vault } = app;
	const paths = Object.entries(metadataCache.resolvedLinks)
		.filter(([path, targets]) => path !== file.path && targets[file.path])
		.map(([path]) => vault.getFileByPath(path))
		.filter((source): source is TFile => source !== null)
		.sort(compare(order));

	const result: SourceReferences[] = [];
	for (const source of paths) {
		const path = source.path;
		const cache = metadataCache.getFileCache(source);
		if (!cache) continue;

		const refs = [...(cache.links ?? []), ...(cache.embeds ?? [])].filter(
			(ref) =>
				metadataCache.getFirstLinkpathDest(getLinkpath(ref.link), path)
					?.path === file.path,
		);
		if (refs.length === 0) continue;

		const lines = (await vault.cachedRead(source)).split('\n');
		const code = (cache.sections ?? []).filter((sec) => sec.type === 'code');
		const inCode = (i: number) =>
			code.some((c) => i >= c.position.start.line && i <= c.position.end.line);

		// A link inside the previous block is already shown there.
		const blocks: ReferenceBlock[] = [];
		let shownUntil = -1;
		const starts = refs.map((ref) => ref.position.start.line);
		for (const start of [...new Set(starts)].sort((a, b) => a - b)) {
			if (start <= shownUntil) continue;
			shownUntil = blockEnd(lines, start, inCode);
			blocks.push({
				line: start,
				text: dedent(lines.slice(start, shownUntil + 1)).join('\n'),
			});
		}
		result.push({ source, blocks });
	}
	return result;
}
