import type { TriggerSpec } from '../../core/trigger/trigger';

export const EMOJI_MARKER = ':';

export const emojiSpec: TriggerSpec = {
	marker: EMOJI_MARKER,
	queryChars: 'A-Za-z0-9_+\\-',
	minChars: 2,
};
