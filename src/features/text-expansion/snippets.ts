export interface Snippet {
	id: string;
	keyword: string;
	text: string;
}

/** The characters a keyword may use, as the inside of a regex class (`u` flag). */
export const KEYWORD_CHARS = '\\p{L}\\p{N}_.\\-';
const KEYWORD = new RegExp(`^[${KEYWORD_CHARS}]+$`, 'u');

export const MAX_RESULTS = 10;

export function isValidKeyword(keyword: string): boolean {
	return KEYWORD.test(keyword);
}

/**
 * The snippets that can be used: a valid keyword and some text. When two
 * share a keyword (ignoring case), the first one wins.
 */
export function validSnippets(list: readonly Snippet[]): Snippet[] {
	const seen = new Set<string>();
	const result: Snippet[] = [];
	for (const snippet of list) {
		const key = snippet.keyword.toLowerCase();
		if (!isValidKeyword(snippet.keyword) || !snippet.text || seen.has(key)) continue;
		seen.add(key);
		result.push(snippet);
	}
	return result;
}

/** Whether a snippet is left out by `validSnippets`, and why. Members of `list` only. */
export function snippetProblem(
	list: readonly Snippet[],
	snippet: Snippet,
): 'keyword' | 'duplicate' | 'text' | null {
	if (!isValidKeyword(snippet.keyword)) return 'keyword';
	if (!snippet.text) return 'text';
	const key = snippet.keyword.toLowerCase();
	// The one `validSnippets` keeps: the first usable snippet with this keyword.
	const winner = list.find(
		(s) => s.keyword.toLowerCase() === key && isValidKeyword(s.keyword) && s.text,
	);
	return winner && winner !== snippet ? 'duplicate' : null;
}

/** A new id, for snippets that have none or share one. */
export function newSnippetId(): string {
	return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Copies the list, giving a fresh id to any snippet whose id is missing or repeated. */
export function withUniqueIds(list: readonly Snippet[]): Snippet[] {
	const seen = new Set<string>();
	return list.map((snippet) => {
		const id = snippet.id && !seen.has(snippet.id) ? snippet.id : newSnippetId();
		seen.add(id);
		return { ...snippet, id };
	});
}

/** Keywords that start with the query, then ones that contain it. */
export function searchSnippets(
	list: readonly Snippet[],
	query: string,
	limit = MAX_RESULTS,
): Snippet[] {
	const q = query.toLowerCase();
	const found: { snippet: Snippet; rank: number }[] = [];
	for (const snippet of list) {
		const word = snippet.keyword.toLowerCase();
		if (word.startsWith(q)) found.push({ snippet, rank: 1 });
		else if (word.includes(q)) found.push({ snippet, rank: 2 });
	}
	found.sort(
		(a, b) =>
			a.rank - b.rank || a.snippet.keyword.localeCompare(b.snippet.keyword),
	);
	return found.slice(0, limit).map((f) => f.snippet);
}
