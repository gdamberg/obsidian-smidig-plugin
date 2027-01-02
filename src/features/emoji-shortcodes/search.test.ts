import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { addRecent, EmojiEntry, MAX_RECENT, searchEmoji } from './search';

const entries: EmojiEntry[] = [
	{ emoji: '😀', names: ['grinning'], tags: ['smile', 'happy'] },
	{ emoji: '😄', names: ['smile'], tags: ['happy'] },
	{ emoji: '😊', names: ['blush'], tags: ['smile'] },
	{ emoji: '🙂', names: ['slightly_smiling_face'], tags: [] },
	{ emoji: '😸', names: ['smile_cat'], tags: [] },
];
const names = (q: string, recent: string[] = [], limit?: number) =>
	searchEmoji(entries, q, recent, limit).map((m) => m.name);

describe('searchEmoji', () => {
	it('ranks prefix, then substring, then tag matches', () => {
		assert.deepEqual(names('smi'), [
			'smile',
			'smile_cat',
			'slightly_smiling_face',
			'blush',
			'grinning',
		]);
	});
	it('puts recent emoji first, most recent first', () => {
		assert.deepEqual(names('smi', ['😊', '🙂']).slice(0, 2), [
			'blush',
			'slightly_smiling_face',
		]);
	});
	it('ignores recent emoji that do not match', () => {
		assert.deepEqual(names('smile_c', ['😀']), ['smile_cat']);
	});
	it('is case-insensitive', () => {
		assert.equal(names('SMI')[0], 'smile');
	});
	it('caps the results', () => {
		assert.equal(names('smi', [], 2).length, 2);
	});
});

describe('addRecent', () => {
	it('moves an emoji to the front without duplicates', () => {
		assert.deepEqual(addRecent(['a', 'b', 'c'], 'b'), ['b', 'a', 'c']);
	});
	it('caps the list', () => {
		const many = Array.from({ length: MAX_RECENT }, (_, i) => `e${i}`);
		const next = addRecent(many, 'new');
		assert.equal(next.length, MAX_RECENT);
		assert.equal(next[0], 'new');
	});
});
