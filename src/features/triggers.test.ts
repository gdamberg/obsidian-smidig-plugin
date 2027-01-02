// The triggers of different features must not claim the same text, or two
// popups would compete. This is the one place that looks at several features.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findTrigger } from '../core/trigger/trigger';
import { emojiSpec } from './emoji-shortcodes/trigger';
import { datesSpec } from './natural-dates/trigger';
import { textSpec } from './text-expansion/trigger';

const specs = {
	emoji: emojiSpec,
	dates: datesSpec('@'),
	text: textSpec(';;'),
};

/** Which features claim the text, as a sorted list of names. */
function claims(text: string): string[] {
	return Object.entries(specs)
		.filter(([, spec]) => findTrigger(text, spec))
		.map(([name]) => name);
}

describe('default triggers', () => {
	it('each claims its own input', () => {
		assert.deepEqual(claims(':smi'), ['emoji']);
		assert.deepEqual(claims('@next friday'), ['dates']);
		assert.deepEqual(claims(';;sig'), ['text']);
		assert.deepEqual(claims(';;'), ['text']);
	});
	it('never claim the same text', () => {
		const inputs = [
			'@today ;;sig', ';;sig @today', '@today :smi', ':smi @today',
			'x ;;sig :smi', ';;:smi', ':;;', '@;;', '@:smi', ';;@today', ':@today',
		];
		for (const input of inputs) {
			assert.ok(claims(input).length <= 1, `${input} → ${claims(input).join(', ')}`);
		}
	});
});
