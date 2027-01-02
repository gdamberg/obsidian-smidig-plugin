export interface TriggerUse {
	name: string;
	marker: string;
}

/**
 * Messages for features that use the same marker. Two suggests on the same
 * text compete, and which one shows depends on start-up order.
 */
export function triggerConflicts(uses: readonly TriggerUse[]): string[] {
	const byMarker = new Map<string, string[]>();
	for (const { name, marker } of uses) {
		byMarker.set(marker, [...(byMarker.get(marker) ?? []), name]);
	}
	const messages: string[] = [];
	for (const [marker, names] of byMarker) {
		if (names.length < 2) continue;
		messages.push(
			`${names.join(' and ')} both use "${marker}" as their trigger, so only one of them shows suggestions. Change one trigger in Smidig settings.`,
		);
	}
	return messages;
}
