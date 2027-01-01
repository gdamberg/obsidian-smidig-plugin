/** How a trigger looks in the text: a marker followed by a query. */
export interface TriggerSpec {
	/** Text that starts the trigger, such as `:`. May be empty. */
	marker: string;
	/**
	 * The characters allowed in the query, as the inside of a regex class.
	 * Already regex-escaped by the caller (`\\-`, `\\]`, `\\^`, `\\\\`).
	 */
	queryChars: string;
	/** Fewest query characters (after the marker) before suggestions show. */
	minChars: number;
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
	const pattern = new RegExp(
		`(^|\\s)${escapeRegExp(spec.marker)}([${spec.queryChars}]*)$`,
	);
	const match = pattern.exec(lineBefore);
	if (!match) return null;
	const query = match[2] ?? '';
	if (query.length < spec.minChars) return null;
	return { start: match.index + (match[1]?.length ?? 0), query };
}
