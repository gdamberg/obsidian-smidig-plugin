import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	canTriggerAt,
	isInsideCodeBlock,
	isInsideFrontmatter,
	isInsideInlineCode,
} from './context';

describe('isInsideFrontmatter', () => {
	const note = ['---', 'title: x', '---', 'body'];
	it('is true for frontmatter lines and delimiters', () => {
		assert.equal(isInsideFrontmatter(note, 1), true);
		assert.equal(isInsideFrontmatter(note, 2), true);
	});
	it('is false after the closing delimiter', () => {
		assert.equal(isInsideFrontmatter(note, 3), false);
	});
	it('is closed only by ---', () => {
		assert.equal(isInsideFrontmatter(['---', 'a', '...', 'b'], 3), false);
	});
	it('needs --- on the first line and a closing one', () => {
		assert.equal(isInsideFrontmatter(['text', '---', 'a', '---'], 2), false);
		assert.equal(isInsideFrontmatter(['---', 'a', 'b'], 1), false);
	});
});

describe('isInsideCodeBlock', () => {
	it('is true between fences and on the fence lines', () => {
		const lines = ['a', '```js', 'code', '```', 'b'];
		assert.deepEqual(
			lines.map((_, i) => isInsideCodeBlock(lines, i)),
			[false, true, true, true, false],
		);
	});
	it('supports tildes', () => {
		assert.equal(isInsideCodeBlock(['~~~', 'x'], 1), true);
	});
	it('needs a closing fence at least as long as the opening one', () => {
		const lines = ['````', '```', 'x', '````', 'y'];
		assert.equal(isInsideCodeBlock(lines, 2), true);
		assert.equal(isInsideCodeBlock(lines, 4), false);
	});
	it('does not close with a different fence character', () => {
		assert.equal(isInsideCodeBlock(['```', '~~~', 'x'], 2), true);
	});
	it('runs to the end of the note when unclosed', () => {
		assert.equal(isInsideCodeBlock(['```', 'x', 'y'], 2), true);
	});
	it('sees fences indented under a list item', () => {
		const lines = ['- item', '    ```', '    :smi', '    ```'];
		assert.equal(isInsideCodeBlock(lines, 2), true);
	});
	it('ignores inline triple backticks', () => {
		assert.equal(isInsideCodeBlock(['```code``` text', 'x'], 1), false);
	});
});

describe('isInsideInlineCode', () => {
	it('is true between backticks', () => {
		assert.equal(isInsideInlineCode('a `:sm` b', 6), true);
	});
	it('is false before and after the code', () => {
		assert.equal(isInsideInlineCode('a `x` :sm', 9), false);
		assert.equal(isInsideInlineCode(':sm `x`', 3), false);
	});
	it('counts an unclosed opener as code', () => {
		assert.equal(isInsideInlineCode('a `:sm', 6), true);
	});
	it('pairs runs of equal length', () => {
		assert.equal(isInsideInlineCode('``a ` :sm``', 9), true);
		assert.equal(isInsideInlineCode('``a`` :sm', 9), false);
	});
});

describe('canTriggerAt', () => {
	it('blocks frontmatter, code blocks and inline code', () => {
		const lines = ['---', 'a: :sm', '---', '```', ':sm', '```', '`:sm`', ':sm'];
		assert.equal(canTriggerAt(lines, 1, 6), false);
		assert.equal(canTriggerAt(lines, 4, 3), false);
		assert.equal(canTriggerAt(lines, 6, 4), false);
		assert.equal(canTriggerAt(lines, 7, 3), true);
	});
	it('ignores fences inside frontmatter', () => {
		const lines = ['---', '```', '---', ':sm'];
		assert.equal(canTriggerAt(lines, 3, 3), true);
	});
});
