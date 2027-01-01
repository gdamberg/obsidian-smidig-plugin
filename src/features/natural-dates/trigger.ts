import { resolveMarker } from '../../core/trigger/marker';
import type { TriggerSpec } from '../../core/trigger/trigger';

export const DEFAULT_TRIGGER = '@';

/**
 * The trigger for a saved marker setting. The query leaves out `:` on purpose,
 * so text for the emoji trigger after a date never matches both.
 */
export function datesSpec(trigger: string): TriggerSpec {
	return {
		marker: resolveMarker(trigger, DEFAULT_TRIGGER),
		queryChars: "A-Za-z0-9'\\-/.,",
		minChars: 2,
		allowSpaces: true,
		maxLength: 30,
	};
}
