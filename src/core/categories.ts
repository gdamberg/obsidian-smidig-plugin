/**
 * The groups on the main settings page, in the order shown. A feature picks
 * one with `category`. A feature without one goes last, under Other.
 */
export const CATEGORIES = [
	'Sidebar and views',
	'Writing',
	'Note details',
	'Developer',
] as const;

export type Category = (typeof CATEGORIES)[number];

export const FALLBACK_CATEGORY = 'Other';

export interface Grouped<T> {
	heading: string;
	items: T[];
}

/**
 * Splits `items` into one group per category, in the fixed category order.
 * Items are sorted by name within a group, and empty groups are left out.
 */
export function groupByCategory<T extends { name: string; category?: string }>(
	items: readonly T[],
	order: readonly string[] = CATEGORIES,
): Grouped<T>[] {
	const headings = [...order, FALLBACK_CATEGORY];
	const groups = new Map<string, T[]>(headings.map((h) => [h, []]));
	for (const item of items) {
		const wanted = item.category;
		const heading = wanted && order.includes(wanted) ? wanted : FALLBACK_CATEGORY;
		groups.get(heading)?.push(item);
	}
	return headings
		.map((heading) => ({
			heading,
			items: (groups.get(heading) ?? []).sort((a, b) =>
				a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
			),
		}))
		.filter((group) => group.items.length > 0);
}
