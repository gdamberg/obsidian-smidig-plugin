import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { escapeHtml, markdownToHtml } from './markdown';

const html = (md: string) => markdownToHtml(md);

describe('text', () => {
	it('escapes HTML and never passes raw HTML through', () => {
		assert.equal(html('a <b>x</b> & "y"'), '<div>a &lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;</div>');
		assert.equal(escapeHtml('<&>'), '&lt;&amp;&gt;');
	});

	it('makes a paragraph of each group of lines, with a break between lines', () => {
		assert.equal(html('one\ntwo\n\nthree'), '<div>one<br>two</div><div>three</div>');
	});

	it('handles Windows line breaks and empty text', () => {
		assert.equal(html('a\r\nb'), '<div>a<br>b</div>');
		assert.equal(html(''), '');
	});
});

describe('headings', () => {
	it('maps # to a heading and ## to a subheading, since the title is the h1', () => {
		assert.equal(html('# A'), '<h2>A</h2>');
		assert.equal(html('## B'), '<h3>B</h3>');
		assert.equal(html('### C'), '<div><b>C</b></div>');
		assert.equal(html('###### D ##'), '<div><b>D</b></div>');
	});
});

describe('emphasis, code and links', () => {
	it('converts bold, italic, strike-through and highlight', () => {
		assert.equal(html('**a** __b__ *c* _d_ ~~e~~ ==f=='), '<div><b>a</b> <b>b</b> <i>c</i> <i>d</i> <strike>e</strike> f</div>');
	});

	it('nests emphasis', () => {
		assert.equal(html('**a *b* c**'), '<div><b>a <i>b</i> c</b></div>');
	});

	it('keeps code as it is, escaped', () => {
		assert.equal(html('use `a<b>**c**` here'), '<div>use <tt>a&lt;b&gt;**c**</tt> here</div>');
	});

	it('keeps an external link and turns other links into their text', () => {
		assert.equal(html('[site](https://example.com/a?b=1&c=2)'), '<div><a href="https://example.com/a?b=1&amp;c=2">site</a></div>');
		assert.equal(html('[mail](mailto:a@b.c) [note](Other.md)'), '<div><a href="mailto:a@b.c">mail</a> note</div>');
	});

	it('turns wikilinks into their text or alias', () => {
		assert.equal(html('[[Plan]] and [[Plan|the plan]] and [[Plan#Goals]]'), '<div>Plan and the plan and Plan &gt; Goals</div>');
	});

	it('does not read * in a sentence as emphasis', () => {
		assert.equal(html('2 * 3 * 4'), '<div>2 * 3 * 4</div>');
	});
});

describe('review fixes', () => {
	it('keeps a list with blank lines between items as one list, so numbers keep counting', () => {
		assert.equal(html('1. a\n\n2. b\n\n3. c'), '<ol><li>a</li><li>b</li><li>c</li></ol>');
		assert.equal(html('- a\n\n- b'), '<ul><li>a</li><li>b</li></ul>');
		assert.equal(html('- a\n\ntext\n\n- b'), '<ul><li>a</li></ul><div>text</div><ul><li>b</li></ul>');
	});

	it('only removes closing hashes of a heading when a space comes before them', () => {
		assert.equal(html('# Learning C#'), '<h2>Learning C#</h2>');
		assert.equal(html('## C# and C#'), '<h3>C# and C#</h3>');
		assert.equal(html('## Closed ##'), '<h3>Closed</h3>');
	});

	it('reads a link with parentheses or a title in its address', () => {
		assert.equal(
			html('[x](https://en.wikipedia.org/wiki/A_(b))'),
			'<div><a href="https://en.wikipedia.org/wiki/A_(b)">x</a></div>',
		);
		assert.equal(html('[x](http://a.com "the title")'), '<div><a href="http://a.com">x</a></div>');
		assert.equal(html('[x](<http://a.com>)'), '<div><a href="http://a.com">x</a></div>');
	});

	it('leaves out an image whose path has parentheses', () => {
		assert.equal(html('a ![](Screenshot (2).png) b'), '<div>a  b</div>');
	});

	it('makes bold italic, and shows an escaped character as itself', () => {
		assert.equal(html('***important***'), '<div><b><i>important</i></b></div>');
		assert.equal(html('2 \\* 3 \\* 4 and \\_x\\_ and \\# not a tag'), '<div>2 * 3 * 4 and _x_ and # not a tag</div>');
		assert.equal(html('a\\\\b'), '<div>a\\b</div>');
	});

	it('does not take a lone pipe line as a table separator', () => {
		assert.equal(html('| a |\n|'), '<table><tbody><tr><td>a</td></tr><tr><td></td></tr></tbody></table>');
	});
});

describe('lists', () => {
	it('makes bullet and numbered lists', () => {
		assert.equal(html('- a\n- b'), '<ul><li>a</li><li>b</li></ul>');
		assert.equal(html('1. a\n2) b'), '<ol><li>a</li><li>b</li></ol>');
	});

	it('nests by indentation', () => {
		assert.equal(
			html('- a\n  - b\n    - c\n- d'),
			'<ul><li>a<ul><li>b<ul><li>c</li></ul></li></ul></li><li>d</li></ul>',
		);
	});

	it('starts a new list when the kind changes at the same level', () => {
		assert.equal(html('- a\n1. b'), '<ul><li>a</li></ul><ol><li>b</li></ol>');
	});

	it('shows tasks as symbols', () => {
		assert.equal(html('- [ ] todo\n- [x] done'), '<ul><li>☐ todo</li><li>☑ done</li></ul>');
	});

	it('keeps a continuation line in its item', () => {
		assert.equal(html('- a\n  more\n- b'), '<ul><li>a<br>more</li><li>b</li></ul>');
	});
});

describe('blocks', () => {
	it('makes a fenced block monospaced, keeping indentation and ignoring markup inside', () => {
		assert.equal(
			html('```js\nif (a) {\n  **x**\n}\n```'),
			'<div><tt>if (a) {<br>&nbsp;&nbsp;**x**<br>}</tt></div>',
		);
	});

	it('runs an unclosed fence to the end', () => {
		assert.equal(html('```\na'), '<div><tt>a</tt></div>');
	});

	it('makes quotes, which may hold other blocks', () => {
		assert.equal(html('> a\n> - b'), '<blockquote><div>a</div><ul><li>b</li></ul></blockquote>');
	});

	it('makes a rule, which wins over a list item, and does not mistake a list item for one', () => {
		assert.equal(html('a\n\n---\n\nb'), '<div>a</div><div>———</div><div>b</div>');
		assert.equal(html('- - -'), '<div>———</div>');
		assert.equal(html('- a - b'), '<ul><li>a - b</li></ul>');
	});

	it('makes a real table, with the header row in bold', () => {
		assert.equal(
			html('| a | b |\n|---|:-:|\n| 1 | **2** |'),
			'<table><tbody><tr><td><b>a</b></td><td><b>b</b></td></tr><tr><td>1</td><td><b>2</b></td></tr></tbody></table>',
		);
	});

	it('makes a table without a header row, pads short rows and keeps escaped pipes', () => {
		assert.equal(html('| a | b |\n| c |'), '<table><tbody><tr><td>a</td><td>b</td></tr><tr><td>c</td><td></td></tr></tbody></table>');
		assert.equal(html('| a \\| b |\n|---|'), '<table><tbody><tr><td><b>a | b</b></td></tr></tbody></table>');
	});

	it('ends a table at the first line that is not a row', () => {
		assert.equal(html('| a |\n|---|\n| 1 |\ntext'), '<table><tbody><tr><td><b>a</b></td></tr><tr><td>1</td></tr></tbody></table><div>text</div>');
	});

	it('drops Obsidian comments', () => {
		assert.equal(html('a\n%% hidden %%\nb'), '<div>a<br>b</div>');
	});
});

describe('embedded files', () => {
	it('leaves out images, PDFs and other embeds, and keeps the text around them', () => {
		assert.equal(html('see ![[pic.png|300]] and ![alt](img/a%20b.jpg) here'), '<div>see  and  here</div>');
		assert.equal(html('![[doc.pdf#page=2]]\n\n![[Some note]] ![[song.mp3]]'), '<div></div><div> </div>');
	});
});
