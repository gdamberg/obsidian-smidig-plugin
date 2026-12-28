import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { plainNotes, splitLinks } from './notes-text';

describe('plainNotes', () => {
	it('leaves plain text alone, apart from trimming', () => {
		assert.equal(plainNotes('  Agenda\n- one\n'), 'Agenda\n- one');
	});

	it('leaves angle brackets that are not HTML tags', () => {
		assert.equal(plainNotes('Use <not html> here'), 'Use <not html> here');
	});

	it('turns line breaks and block ends into new lines', () => {
		assert.equal(plainNotes('One<br>Two<br/>Three'), 'One\nTwo\nThree');
		assert.equal(plainNotes('<p>One</p><p>Two</p>'), 'One\nTwo');
	});

	it('removes tags and decodes the common entities', () => {
		assert.equal(
			plainNotes('<b>Q&amp;A</b> &lt;soon&gt; &quot;hi&quot; it&#39;s&nbsp;on'),
			'Q&A <soon> "hi" it\'s on',
		);
	});

	it('does not leave more than one empty line', () => {
		assert.equal(plainNotes('<p>One</p><p></p><p></p><p>Two</p>'), 'One\n\nTwo');
	});
});

describe('splitLinks', () => {
	it('returns plain text as one piece', () => {
		assert.deepEqual(splitLinks('Just text'), [{ text: 'Just text' }]);
	});

	it('cuts out web links', () => {
		assert.deepEqual(splitLinks('See https://x.io/a?b=1 now'), [
			{ text: 'See ' },
			{ text: 'https://x.io/a?b=1', url: 'https://x.io/a?b=1' },
			{ text: ' now' },
		]);
	});

	it('stops a link at a closing bracket or quote', () => {
		assert.deepEqual(splitLinks('(https://y.io)'), [
			{ text: '(' },
			{ text: 'https://y.io', url: 'https://y.io' },
			{ text: ')' },
		]);
	});

	it('finds several links', () => {
		const links = splitLinks('http://a.io https://b.io').filter((p) => p.url);
		assert.equal(links.length, 2);
	});
});
