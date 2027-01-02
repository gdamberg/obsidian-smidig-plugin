/**
 * The trigger text to use: 1 to 3 characters, without whitespace, letters or
 * digits (those would fire on ordinary words), else the fallback.
 */
export function resolveMarker(value: string, fallback: string): string {
	const marker = value.trim();
	return marker.length >= 1 &&
		marker.length <= 3 &&
		!/[\s\p{L}\p{N}]/u.test(marker)
		? marker
		: fallback;
}
