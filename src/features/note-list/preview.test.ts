import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { previewOf } from './preview';

describe('previewOf', () => {
	it('skips properties and a leading heading', () => {
		assert.equal(previewOf('---\ntags: a\n---\n# Title\n\nHello'), 'Hello');
	});

	it('recognises an empty properties block', () => {
		assert.equal(previewOf('---\n---\nHello\n\ntext\n---\nmore'), 'Hello');
		assert.equal(previewOf('---\n---\n'), '');
	});

	it('strips Markdown that would be noise', () => {
		assert.equal(previewOf('Hello **world** [[x|link]] and [t](https://x.io)'), 'Hello world link and t');
		assert.equal(previewOf('> quoted ==text=='), 'quoted text');
	});

	it('drops list and task markers', () => {
		assert.equal(previewOf('- [ ] do it\n- more\n1. last'), 'do it more last');
	});

	it('skips lines that only embed something', () => {
		assert.equal(previewOf('![[a.png]]\n\nText'), 'Text');
		assert.equal(previewOf('![alt](a.png)\nText'), 'Text');
	});

	it('joins lines of the first paragraph and stops at an empty line', () => {
		assert.equal(previewOf('One\nTwo\n\nThree'), 'One Two');
	});

	it('ends the paragraph at a heading, a rule or a code block', () => {
		assert.equal(previewOf('Intro\n## Section\nBody'), 'Intro');
		assert.equal(previewOf('Intro\n---\nAfter'), 'Intro');
		assert.equal(previewOf('Intro\n```\ncode\n```\nAfter'), 'Intro');
	});

	it('skips a code block at the start', () => {
		assert.equal(previewOf('```js\nx\n```\nText'), 'Text');
	});

	it('is empty for a note with nothing to show', () => {
		assert.equal(previewOf(''), '');
		assert.equal(previewOf('# only a heading\n'), '');
	});

	it('is cut to a fixed length', () => {
		assert.equal(previewOf('word '.repeat(200)).length <= 280, true);
	});
});
