import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { samePaths, sameSet } from './same-list';

const files = (...paths: string[]) => paths.map((path) => ({ path }));

describe('samePaths', () => {
	it('is true for the same paths in the same order', () => {
		assert.equal(samePaths(files('a', 'b'), files('a', 'b')), true);
		assert.equal(samePaths([], []), true);
	});
	it('is false when the order, a path or the length differs', () => {
		assert.equal(samePaths(files('a', 'b'), files('b', 'a')), false);
		assert.equal(samePaths(files('a', 'b'), files('a', 'c')), false);
		assert.equal(samePaths(files('a'), files('a', 'b')), false);
	});
});

describe('sameSet', () => {
	it('compares values, not order', () => {
		assert.equal(sameSet(new Set(['a', 'b']), new Set(['b', 'a'])), true);
		assert.equal(sameSet(new Set(['a']), new Set(['a', 'b'])), false);
		assert.equal(sameSet(new Set(['a', 'b']), new Set(['a', 'c'])), false);
	});
});
