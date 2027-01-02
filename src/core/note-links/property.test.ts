import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { linksIn, propertyName, withLink } from './property';

describe('propertyName', () => {
	it('accepts letters, digits, dash and underscore', () => {
		assert.equal(propertyName(' my-notes_1 ', 'x'), 'my-notes_1');
		assert.equal(propertyName('anteckningar', 'x'), 'anteckningar');
	});
	it('gives the fallback for anything that would break a YAML key', () => {
		for (const bad of ['', 'a b', 'a:b', 'a#b', undefined, 5]) {
			assert.equal(propertyName(bad, 'fallback'), 'fallback');
		}
	});
});

describe('linksIn', () => {
	it('keeps only the values with the prefix', () => {
		assert.deepEqual(linksIn(['a://1', 'b://2', 3, null, 'a://4'], 'a://'), ['a://1', 'a://4']);
		assert.deepEqual(linksIn('a://1', 'a://'), ['a://1']);
		assert.deepEqual(linksIn(undefined, 'a://'), []);
	});
});

describe('withLink', () => {
	it('starts a list, adds to one, and turns a single value into a list', () => {
		assert.deepEqual(withLink(undefined, 'a'), ['a']);
		assert.deepEqual(withLink('', 'a'), ['a']);
		assert.deepEqual(withLink(['x'], 'a'), ['x', 'a']);
		assert.deepEqual(withLink('x', 'a'), ['x', 'a']);
	});
	it('does not add the same link twice', () => {
		assert.deepEqual(withLink(['a', 'b'], 'a'), ['a', 'b']);
	});
});
