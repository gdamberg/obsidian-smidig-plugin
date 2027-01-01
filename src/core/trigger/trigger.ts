/** How a trigger looks in the text: a marker followed by a query. */
export interface TriggerSpec {
	/** Text that starts the trigger, such as `:`. May be empty. */
	marker: string;
	/**
	 * The characters allowed in the query, as the inside of a regex class (`u` flag, so `\p{L}` works).
	 * Already regex-escaped by the caller (`\\-`, `\\]`, `\\^`, `\\\\`).
	 */
	queryChars: string;
	/** Fewest query characters (after the marker) before suggestions show. */
	minChars: number;
	/** Let the query contain spaces, for multi-word input. Default: false. */
	allowSpaces?: boolean;
	/** Longest query. Stops a marker from matching the rest of a long line. */
	maxLength?: number;
}

export interface TriggerMatch {
	/** Offset of the marker in the line. */
	start: number;
	query: string;
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Finds a trigger that ends at the cursor. It has to start at the beginning
 * of the line or after whitespace, so `10:30` and `https://x` don't match.
 */
export function findTrigger(
	lineBefore: string,
	spec: TriggerSpec,
): TriggerMatch | null {
	const chars = spec.allowSpaces ? `${spec.queryChars} ` : spec.queryChars;
	const max = spec.maxLength === undefined ? '' : `${spec.maxLength}`;
	const pattern = new RegExp(
		`(^|\\s)${escapeRegExp(spec.marker)}([${chars}]{0,${max}})$`,
		'u',
	);
	const match = pattern.exec(lineBefore);
	if (!match) return null;
	const query = match[2] ?? '';
	// A marker followed by a space is prose ('lunch @ noon'), not a trigger.
	if (spec.allowSpaces && query.startsWith(' ')) return null;
	if (query.trim().length < spec.minChars) return null;
	return { start: match.index + (match[1]?.length ?? 0), query };
}
