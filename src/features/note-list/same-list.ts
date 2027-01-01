/** Whether two lists hold the same paths in the same order. */
export function samePaths(
	a: readonly { path: string }[],
	b: readonly { path: string }[],
): boolean {
	return a.length === b.length && a.every((file, i) => file.path === b[i]?.path);
}

/** Whether two sets hold the same values. */
export function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
	return a.size === b.size && [...a].every((value) => b.has(value));
}
