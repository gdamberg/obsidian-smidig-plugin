import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { embedAt, findEmbeds, parseSize, sizeOf, withSize } from './embed';

function size(line: string, ch: number, px: number): string | null {
	const embed = embedAt(line, ch);
	const text = embed && withSize(embed, px);
	return embed && text !== null
		? line.slice(0, embed.start) + text + line.slice(embed.end)
		: null;
}

describe('findEmbeds', () => {
	it('finds wiki and markdown embeds in order, with their kind', () => {
		const line = 'a ![](b.JPG) c ![[d.pdf#page=2]] e ![[note]] f [[link.png]]';
		assert.deepEqual(
			findEmbeds(line).map((e) => [e.text, e.kind]),
			[
				['![](b.JPG)', 'image'],
				['![[d.pdf#page=2]]', 'pdf'],
				['![[note]]', null],
			],
		);
	});

	it('does not treat a plain link or a file without an extension as an embed to size', () => {
		assert.deepEqual(findEmbeds('[[a.png]] [x](a.png) ![[README]]').map((e) => e.kind), [null]);
	});
});

describe('findEmbeds: what does not count', () => {
	it('skips inline code and an escaped embed', () => {
		assert.deepEqual(findEmbeds('`![[a.png]]` and \\![[b.png]]').length, 0);
		assert.deepEqual(findEmbeds('`x` ![[a.png]]').map((e) => e.text), ['![[a.png]]']);
	});
	it('reads paths with parentheses and spaces', () => {
		assert.equal(size('![](Screenshot (2).png)', 3, 300), '![|300](Screenshot (2).png)');
		assert.equal(size('![](my file.png "A title")', 3, 300), '![|300](my file.png "A title")');
		assert.equal(size('a ![](x (1).pdf) b ![[c.png]]', 5, 600), 'a ![](x (1).pdf#height=600) b ![[c.png]]');
	});
});

describe('embedAt', () => {
	const line = 'x ![[a.png]] y';
	it('matches inside the embed and at its edges', () => {
		assert.equal(embedAt(line, 2)?.text, '![[a.png]]');
		assert.equal(embedAt(line, 7)?.text, '![[a.png]]');
		assert.equal(embedAt(line, 12)?.text, '![[a.png]]');
	});
	it('does not match outside', () => {
		assert.equal(embedAt(line, 0), null);
		assert.equal(embedAt(line, 14), null);
	});
	it('picks the embed the cursor is inside when two touch', () => {
		const two = '![[a.png]]![[b.png]]';
		assert.equal(embedAt(two, 10)?.text, '![[b.png]]');
		assert.equal(embedAt(two, 20)?.text, '![[b.png]]');
	});
});

describe('withSize: images', () => {
	it('adds a width', () => {
		assert.equal(size('![[a.png]]', 3, 300), '![[a.png|300]]');
		assert.equal(size('![](a.png)', 3, 300), '![|300](a.png)');
	});
	it('replaces a width and a width with height', () => {
		assert.equal(size('![[a.png|100]]', 3, 400), '![[a.png|400]]');
		assert.equal(size('![[a.png|100x50]]', 3, 400), '![[a.png|400]]');
		assert.equal(size('![pic|100](a.png)', 3, 400), '![pic|400](a.png)');
	});
	it('keeps alt text and leaves the rest of the line alone', () => {
		assert.equal(size('see ![[a.png|my pic]] now', 6, 200), 'see ![[a.png|my pic|200]] now');
		assert.equal(size('![pic](a%20b.png)', 3, 200), '![pic|200](a%20b.png)');
	});
	it('does not read a number in the alt text as a size unless it is the last part', () => {
		assert.equal(size('![[a.png|2024|small]]', 3, 200), '![[a.png|2024|small|200]]');
	});
});

describe('withSize: PDFs', () => {
	it('adds a height', () => {
		assert.equal(size('![[a.pdf]]', 3, 600), '![[a.pdf#height=600]]');
	});
	it('keeps other parameters and replaces an old height', () => {
		assert.equal(size('![[a.pdf#page=3]]', 3, 600), '![[a.pdf#page=3&height=600]]');
		assert.equal(size('![[a.pdf#page=3&height=300]]', 3, 600), '![[a.pdf#page=3&height=600]]');
	});
	it('keeps the alias', () => {
		assert.equal(size('![[a.pdf|report]]', 3, 600), '![[a.pdf#height=600|report]]');
	});
	it('handles markdown PDF embeds, with angle brackets and a title', () => {
		assert.equal(size('![](a.pdf)', 3, 600), '![](a.pdf#height=600)');
		assert.equal(size('![](<my file.pdf#page=2>)', 3, 600), '![](<my file.pdf#page=2&height=600>)');
		assert.equal(size('![](a.pdf "Title")', 3, 600), '![](a.pdf#height=600 "Title")');
	});
});

describe('withSize: other embeds', () => {
	it('returns null', () => {
		assert.equal(size('![[note]]', 3, 300), null);
		assert.equal(size('![[clip.mp4]]', 3, 300), null);
	});
});

describe('parseSize', () => {
	it('accepts whole numbers in range', () => {
		assert.equal(parseSize('400', 1), 400);
		assert.equal(parseSize(' 250 ', 400), 250);
	});
	it('falls back otherwise', () => {
		for (const bad of ['', 'abc', '4.5', '-3', '5', '20000', undefined]) {
			assert.equal(parseSize(bad, 400), 400);
		}
	});
});

describe('sizeOf', () => {
	const of = (line: string) => {
		const embed = findEmbeds(line)[0];
		return embed ? sizeOf(embed) : undefined;
	};
	it('reads an image width, also with a height or alt text', () => {
		assert.equal(of('![[a.png|300]]'), 300);
		assert.equal(of('![[a.png|300x200]]'), 300);
		assert.equal(of('![[a.png|my pic|300]]'), 300);
		assert.equal(of('![pic|250](a.png)'), 250);
		assert.equal(of('![|250](a.png)'), 250);
	});
	it('reads a PDF height', () => {
		assert.equal(of('![[a.pdf#height=600]]'), 600);
		assert.equal(of('![[a.pdf#page=2&height=600|report]]'), 600);
		assert.equal(of('![](<my file.pdf#height=600>)'), 600);
	});
	it('is null without a size, or for an embed that cannot be sized', () => {
		assert.equal(of('![[a.png]]'), null);
		assert.equal(of('![[a.png|alt]]'), null);
		assert.equal(of('![[a.pdf#page=2]]'), null);
		assert.equal(of('![[note]]'), null);
	});
	it('agrees with withSize', () => {
		for (const line of ['![[a.png]]', '![x](a.png)', '![[a.pdf#page=2]]']) {
			const embed = findEmbeds(line)[0];
			const text = embed && withSize(embed, 480);
			const again = text ? findEmbeds(text)[0] : undefined;
			assert.equal(again && sizeOf(again), 480);
		}
	});
});
