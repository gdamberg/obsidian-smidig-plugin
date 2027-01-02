import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BROWSERS, browserFor, browserOptions } from './browsers';
import { markdownLink, tidyTitle, tidyUrl } from './link';

describe('markdownLink', () => {
	it('uses the page title as the text', () => {
		assert.equal(markdownLink('Example Domain', 'https://example.com/'), '[Example Domain](https://example.com/)');
	});

	it('uses the selected text instead of the title', () => {
		assert.equal(markdownLink('Example Domain', 'https://example.com/', 'my phrase'), '[my phrase](https://example.com/)');
	});

	it('uses the address as the text when the page has no title', () => {
		assert.equal(markdownLink('  ', 'https://example.com/a'), '[https://example.com/a](https://example.com/a)');
	});
});

describe('tidyTitle', () => {
	it('puts the title on one line and trims it', () => {
		assert.equal(tidyTitle('  A\n  long   title \t'), 'A long title');
	});

	it('escapes brackets and backslashes so the link text stays whole', () => {
		assert.equal(tidyTitle('[draft] a\\b'), '\\[draft\\] a\\\\b');
		assert.equal(markdownLink('[a] b', 'https://x.y'), '[\\[a\\] b](https://x.y)');
	});

	it('leaves the rest of the title alone, such as a site name', () => {
		assert.equal(tidyTitle('Page - Site | Name'), 'Page - Site | Name');
	});
});

describe('tidyUrl', () => {
	it('encodes spaces and parentheses, which would end the link', () => {
		assert.equal(tidyUrl('https://en.wikipedia.org/wiki/A_(b)'), 'https://en.wikipedia.org/wiki/A_%28b%29');
		assert.equal(tidyUrl(' https://x.y/a b '), 'https://x.y/a%20b');
	});

	it('keeps other addresses as they are', () => {
		assert.equal(tidyUrl('https://x.y/?a=1&b=2#top'), 'https://x.y/?a=1&b=2#top');
		assert.equal(tidyUrl('file:///Users/me/a.pdf'), 'file:///Users/me/a.pdf');
	});
});

describe('browsers', () => {
	it('falls back to Safari for anything unknown', () => {
		for (const bad of [undefined, '', 'firefox', 'toString', 5, null]) {
			assert.equal(browserFor(bad), BROWSERS.safari, String(bad));
		}
		assert.equal(browserFor('chrome'), BROWSERS.chrome);
	});

	it('lists the browsers for the setting, without Firefox', () => {
		assert.deepEqual(Object.keys(browserOptions()), ['safari', 'chrome', 'arc', 'brave']);
	});

	it('names the front tab the way each browser does', () => {
		assert.equal(BROWSERS.safari.tab, 'currentTab');
		for (const id of ['chrome', 'arc', 'brave'] as const) assert.equal(BROWSERS[id].tab, 'activeTab');
	});
});
