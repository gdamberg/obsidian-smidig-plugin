import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveMarker } from './marker';

describe('resolveMarker', () => {
	it('accepts 1 to 3 characters without whitespace', () => {
		assert.equal(resolveMarker('@', ';;'), '@');
		assert.equal(resolveMarker(' // ', ';;'), '//');
		assert.equal(resolveMarker('abc', ';;'), 'abc');
	});
	it('falls back', () => {
		for (const bad of ['', '  ', 'a b', 'abcd']) {
			assert.equal(resolveMarker(bad, ';;'), ';;');
		}
	});
});
