/** The trigger text to use: 1 to 3 characters without whitespace, else the fallback. */
export function resolveMarker(value: string, fallback: string): string {
	const marker = value.trim();
	return marker.length >= 1 && marker.length <= 3 && !/\s/.test(marker)
		? marker
		: fallback;
}
