import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { blockEnd, dedent } from './references';

describe('blockEnd', () => {
	const lines = ['Intro', 'See [[Target]]', 'more text', '', 'Next paragraph'];

	it('ends at the line before the next empty line', () => {
		assert.equal(blockEnd(lines, 1), 2);
	});

	it('starts on the line that was given and ignores the lines above', () => {
		assert.equal(blockEnd(lines, 2), 2);
	});

	it('ends at the end of the note when there is no empty line', () => {
		assert.equal(blockEnd(lines, 4), 4);
		assert.equal(blockEnd(['a', 'b', 'c'], 0), 2);
	});

	it('treats a list without empty lines as one block', () => {
		assert.equal(blockEnd(['- a [[T]]', '  - b', '- c', '', 'x'], 0), 2);
	});

	it('does not end at an empty line inside a code block', () => {
		const code = ['See [[T]]', '```', 'a', '', 'b', '```', '', 'after'];
		const inCode = (line: number) => line >= 2 && line <= 4;
		assert.equal(blockEnd(code, 0, inCode), 5);
	});

	it('does not run past the end when the line is beyond the note', () => {
		assert.equal(blockEnd(['a'], 5), 0);
	});
});

describe('dedent', () => {
	it('removes the indent of the first line from every line', () => {
		assert.deepEqual(dedent(['\t- a [[T]]', '\t\t- b', '\t- c']), ['- a [[T]]', '\t- b', '- c']);
	});

	it('trims a line that is indented less than the first', () => {
		assert.deepEqual(dedent(['    a', '  b']), ['a', 'b']);
	});

	it('leaves lines without an indent alone', () => {
		assert.deepEqual(dedent(['a', 'b']), ['a', 'b']);
	});
});
