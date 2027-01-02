import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { triggerConflicts } from './conflicts';

describe('triggerConflicts', () => {
	it('is empty when every marker differs', () => {
		assert.deepEqual(
			triggerConflicts([
				{ name: 'A', marker: ':' },
				{ name: 'B', marker: '@' },
			]),
			[],
		);
	});
	it('names the features that share a marker', () => {
		const [message, ...rest] = triggerConflicts([
			{ name: 'Natural dates', marker: '@' },
			{ name: 'Emoji', marker: ':' },
			{ name: 'Text expansion', marker: '@' },
		]);
		assert.equal(rest.length, 0);
		assert.match(message ?? '', /Natural dates and Text expansion both use "@"/);
	});
	it('reports each shared marker once', () => {
		assert.equal(
			triggerConflicts([
				{ name: 'A', marker: ':' },
				{ name: 'B', marker: ':' },
				{ name: 'C', marker: '@' },
				{ name: 'D', marker: '@' },
			]).length,
			2,
		);
	});
});
