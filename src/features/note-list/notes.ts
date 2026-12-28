import { App, moment, TFile } from 'obsidian';
import { hasOpenTask, tagsOf } from './note-info';
import { matchesQuery, parseQuery, Query, Searchable } from './query';

export type SortKey =
	| 'modified-desc'
	| 'modified-asc'
	| 'created-desc'
	| 'created-asc'
	| 'title-asc'
	| 'title-desc';

export interface Chips {
	today: boolean;
	week: boolean;
	bookmarked: boolean;
	todo: boolean;
	hideDaily: boolean;
}

export interface NamedFilter {
	id: string;
	name: string;
	search: string;
}

/** Everything that decides which notes are listed, and in what order. */
export interface ListState {
	sort: SortKey;
	search: string;
	chips: Chips;
	/** Ids of the named filters that are on. */
	namedOn: string[];
	named: NamedFilter[];
	/** List bookmarked notes first. */
	pin: boolean;
}

interface Internals {
	internalPlugins?: {
		getEnabledPluginById?(id: string): unknown;
	};
}

function corePlugin<T>(app: App, id: string): T | null {
	const plugin = (app as unknown as Internals).internalPlugins?.getEnabledPluginById?.(id);
	return (plugin as T | undefined) ?? null;
}

/** The Bookmarks core plugin's instance, or null while it is off. */
export interface Bookmarks {
	getBookmarks?(): { type: string; path?: string }[];
	on?(name: 'changed', callback: () => void): ReturnType<App['vault']['on']>;
}

export function bookmarksPlugin(app: App): Bookmarks | null {
	return corePlugin<Bookmarks>(app, 'bookmarks');
}

/** Paths of the notes in your bookmarks, including those in groups. Empty while the plugin is off. */
export function bookmarkedPaths(app: App): Set<string> {
	const paths = new Set<string>();
	for (const item of bookmarksPlugin(app)?.getBookmarks?.() ?? []) {
		if (item.type === 'file' && item.path) paths.add(item.path);
	}
	return paths;
}

interface DailyNotes {
	options?: { folder?: string; format?: string };
	getFormat?(): string;
}

export function dailyNotesEnabled(app: App): boolean {
	return corePlugin<DailyNotes>(app, 'daily-notes') !== null;
}

/** Filters of Settings → Files and links → Excluded files, as Obsidian reads them. */
function excludedMatchers(app: App): RegExp[] {
	// Not in the public API, so reach it defensively.
	const vault = app.vault as unknown as { getConfig?(key: string): unknown };
	const filters = vault.getConfig?.('userIgnoreFilters');
	if (!Array.isArray(filters)) return [];
	const matchers: RegExp[] = [];
	for (const raw of filters) {
		const filter = typeof raw === 'string' ? raw.trim() : '';
		if (!filter) continue;
		try {
			matchers.push(
				filter.length > 2 && filter.startsWith('/') && filter.endsWith('/')
					? new RegExp(filter.slice(1, -1), 'i')
					: new RegExp(`^${filter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'),
			);
		} catch {
			// A bad pattern is ignored, as Obsidian does.
		}
	}
	return matchers;
}

/** A test for "is this note a daily note", from the core Daily notes settings. */
function dailyNoteTest(app: App): (file: TFile) => boolean {
	const plugin = corePlugin<DailyNotes>(app, 'daily-notes');
	if (!plugin) return () => false;
	const folder = (plugin.options?.folder ?? '').trim().replace(/^\/+|\/+$/g, '');
	const format =
		plugin.getFormat?.() || plugin.options?.format?.trim() || 'YYYY-MM-DD';
	const prefix = folder ? `${folder}/` : '';
	return (file) => {
		if (!file.path.startsWith(prefix)) return false;
		const name = file.path.slice(prefix.length, -'.md'.length);
		return moment(name, format, true).isValid();
	};
}

function compare(sort: SortKey): (a: TFile, b: TFile) => number {
	const title = (a: TFile, b: TFile) =>
		a.basename.localeCompare(b.basename, undefined, {
			numeric: true,
			sensitivity: 'base',
		});
	switch (sort) {
		case 'modified-desc':
			return (a, b) => b.stat.mtime - a.stat.mtime || title(a, b);
		case 'modified-asc':
			return (a, b) => a.stat.mtime - b.stat.mtime || title(a, b);
		case 'created-desc':
			return (a, b) => b.stat.ctime - a.stat.ctime || title(a, b);
		case 'created-asc':
			return (a, b) => a.stat.ctime - b.stat.ctime || title(a, b);
		case 'title-asc':
			return title;
		case 'title-desc':
			return (a, b) => title(b, a);
	}
}

/** True if any chip is on. The search box has its own outline, so it isn't counted. */
export function anyChipOn(state: ListState, app: App): boolean {
	const { chips } = state;
	return (
		chips.today ||
		chips.week ||
		chips.todo ||
		(chips.bookmarked && bookmarksPlugin(app) !== null) ||
		(chips.hideDaily && dailyNotesEnabled(app)) ||
		state.named.some((f) => state.namedOn.includes(f.id))
	);
}

/** The notes to list, filtered and sorted. */
export function buildList(
	app: App,
	state: ListState,
	bookmarked: Set<string>,
): TFile[] {
	const { chips } = state;
	const excluded = excludedMatchers(app);
	const bookmarks = bookmarksPlugin(app);
	const isDaily =
		chips.hideDaily && dailyNotesEnabled(app) ? dailyNoteTest(app) : null;
	const since = chips.today
		? moment().startOf('day').valueOf()
		: chips.week
			? moment().startOf('week').valueOf()
			: 0;

	const queries: Query[] = [parseQuery(state.search)];
	for (const filter of state.named) {
		if (state.namedOn.includes(filter.id)) queries.push(parseQuery(filter.search));
	}
	const needsTags = queries.some((q) =>
		[...q.include, ...q.exclude].some((t) => t.kind === 'tag'),
	);
	const needsTodo =
		chips.todo ||
		queries.some((q) =>
			[...q.include, ...q.exclude].some((t) => t.kind === 'todo'),
		);

	const files = app.vault.getMarkdownFiles().filter((file) => {
		if (excluded.some((re) => re.test(file.path))) return false;
		if (since && file.stat.mtime < since) return false;
		if (chips.bookmarked && bookmarks && !bookmarked.has(file.path)) return false;
		if (isDaily?.(file)) return false;
		const todo = needsTodo ? hasOpenTask(app, file) : false;
		if (chips.todo && !todo) return false;
		const note: Searchable = {
			path: file.path,
			tags: needsTags ? tagsOf(app, file).map((t) => t.toLowerCase()) : [],
			todo,
		};
		return queries.every((q) => matchesQuery(note, q));
	});
	files.sort(compare(state.sort));
	if (!state.pin || bookmarked.size === 0) return files;
	// Bookmarked notes first. Each half keeps the chosen order.
	return [
		...files.filter((f) => bookmarked.has(f.path)),
		...files.filter((f) => !bookmarked.has(f.path)),
	];
}
