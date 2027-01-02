export interface EmojiEntry {
	emoji: string;
	names: string[];
	tags: string[];
}

export interface EmojiMatch {
	emoji: string;
	/** The shortcode that matched, without colons. */
	name: string;
}

export const MAX_RECENT = 20;
export const MAX_RESULTS = 10;

/** 1 = name starts with it, 2 = name contains it, 3 = a tag matches. */
function rank(
	entry: EmojiEntry,
	query: string,
): { rank: number; name: string } | null {
	const starts = entry.names.find((n) => n.startsWith(query));
	if (starts) return { rank: 1, name: starts };
	const contains = entry.names.find((n) => n.includes(query));
	if (contains) return { rank: 2, name: contains };
	if (entry.tags.some((t) => t.includes(query))) {
		return { rank: 3, name: entry.names[0] ?? '' };
	}
	return null;
}

/**
 * Matches for what was typed after the colon. Recently used emoji come first
 * (most recent first), then name prefix matches, name substring matches and
 * tag matches. `recent` holds emoji characters, most recent first.
 */
export function searchEmoji(
	entries: readonly EmojiEntry[],
	query: string,
	recent: readonly string[],
	limit = MAX_RESULTS,
): EmojiMatch[] {
	const q = query.toLowerCase();
	const found: { match: EmojiMatch; recent: number; rank: number }[] = [];
	for (const entry of entries) {
		const hit = rank(entry, q);
		if (!hit || !hit.name) continue;
		const recentIndex = recent.indexOf(entry.emoji);
		found.push({
			match: { emoji: entry.emoji, name: hit.name },
			recent: recentIndex === -1 ? Infinity : recentIndex,
			rank: hit.rank,
		});
	}
	found.sort(
		(a, b) =>
			(a.recent === b.recent ? 0 : a.recent < b.recent ? -1 : 1) ||
			a.rank - b.rank ||
			a.match.name.length - b.match.name.length ||
			a.match.name.localeCompare(b.match.name),
	);
	return found.slice(0, limit).map((f) => f.match);
}

/** Moves an emoji to the front of the recent list, without duplicates. */
export function addRecent(recent: readonly string[], emoji: string): string[] {
	return [emoji, ...recent.filter((e) => e !== emoji)].slice(0, MAX_RECENT);
}
