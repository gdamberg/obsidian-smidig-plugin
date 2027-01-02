import { resolveMarker } from '../../core/trigger/marker';
import type { TriggerSpec } from '../../core/trigger/trigger';
import { KEYWORD_CHARS } from './snippets';

export const DEFAULT_TRIGGER = ';;';

/** The trigger for a saved marker setting. */
export function textSpec(trigger: string): TriggerSpec {
	return {
		marker: resolveMarker(trigger, DEFAULT_TRIGGER),
		queryChars: KEYWORD_CHARS,
		minChars: 0,
		maxLength: 40,
	};
}
