/** One thing a note can be tested against in the search box or a named filter. */
export type Term =
	| { kind: 'text'; text: string }
	| { kind: 'tag'; tag: string }
	| { kind: 'folder'; folder: string }
	| { kind: 'todo' };

export interface Query {
	include: Term[];
	exclude: Term[];
}

/** What a note offers to a query. Tags are lower case and have no `#`. */
export interface Searchable {
	path: string;
	tags: string[];
	todo: boolean;
}

// An optional minus, an optional `folder:` or `is:` prefix, then a quoted
// phrase or a bare word. An unclosed quote falls through to the bare word.
const TOKEN = /(-?)(?:(folder|is):)?(?:"([^"]*)"|(\S+))/g;

export function parseQuery(source: string): Query {
	const query: Query = { include: [], exclude: [] };
	for (const match of source.matchAll(TOKEN)) {
		const [, minus, prefix, quoted, bare] = match;
		const term = toTerm(prefix, quoted, bare);
		if (term) (minus ? query.exclude : query.include).push(term);
	}
	return query;
}

function toTerm(
	prefix: string | undefined,
	quoted: string | undefined,
	bare: string | undefined,
): Term | null {
	const value = (quoted ?? bare ?? '').replace(/^"/, '');
	if (prefix === 'folder') {
		const folder = value.replace(/^\/+|\/+$/g, '').toLowerCase();
		return folder ? { kind: 'folder', folder } : null;
	}
	if (prefix === 'is') {
		// `is:todo` is the only one. Anything else is an ordinary word.
		if (bare?.toLowerCase() === 'todo') return { kind: 'todo' };
		return { kind: 'text', text: `is:${value}`.toLowerCase() };
	}
	if (quoted === undefined && value.startsWith('#') && value.length > 1) {
		return { kind: 'tag', tag: value.slice(1).toLowerCase() };
	}
	return value ? { kind: 'text', text: value.toLowerCase() } : null;
}

function matchesTerm(note: Searchable, term: Term): boolean {
	switch (term.kind) {
		case 'text':
			return note.path.toLowerCase().includes(term.text);
		case 'tag':
			return note.tags.some(
				(tag) => tag === term.tag || tag.startsWith(`${term.tag}/`),
			);
		case 'folder': {
			const slash = note.path.lastIndexOf('/');
			const folder = slash < 0 ? '' : note.path.slice(0, slash).toLowerCase();
			return `/${folder}/`.includes(`/${term.folder}/`);
		}
		case 'todo':
			return note.todo;
	}
}

/** Every included term must match and no excluded term may. */
export function matchesQuery(note: Searchable, query: Query): boolean {
	return (
		query.include.every((term) => matchesTerm(note, term)) &&
		!query.exclude.some((term) => matchesTerm(note, term))
	);
}
