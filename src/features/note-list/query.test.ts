import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { matchesQuery, parseQuery, Searchable } from './query';

function note(path: string, tags: string[] = [], todo = false): Searchable {
	return { path, tags, todo };
}

function matches(query: string, n: Searchable): boolean {
	return matchesQuery(n, parseQuery(query));
}

describe('search words', () => {
	it('matches every note when empty', () => {
		assert.equal(matches('', note('a.md')), true);
	});

	it('matches the title or path, ignoring case', () => {
		assert.equal(matches('plan', note('Work/Plan.md')), true);
		assert.equal(matches('work', note('Work/x.md')), true);
		assert.equal(matches('plan', note('Work/x.md')), false);
	});

	it('needs every word', () => {
		assert.equal(matches('big plan', note('big plan.md')), true);
		assert.equal(matches('big plan', note('big.md')), false);
	});

	it('matches a quoted phrase as one piece', () => {
		assert.equal(matches('"big plan"', note('big plan.md')), true);
		assert.equal(matches('"big plan"', note('big x plan.md')), false);
	});

	it('treats an unclosed quote as a word', () => {
		assert.equal(matches('"plan', note('plan.md')), true);
	});
});

describe('#tag', () => {
	it('matches the tag and its nested tags', () => {
		assert.equal(matches('#project', note('a.md', ['project'])), true);
		assert.equal(matches('#project', note('a.md', ['project/alpha'])), true);
	});

	it('does not match a tag that only starts the same', () => {
		assert.equal(matches('#project', note('a.md', ['projects'])), false);
	});

	it('ignores case', () => {
		assert.equal(matches('#Project', note('a.md', ['project'])), true);
	});

	it('matches nothing when the note has no tags', () => {
		assert.equal(matches('#project', note('a.md')), false);
	});
});

describe('folder:', () => {
	it('matches a folder anywhere in the path, and its subfolders', () => {
		assert.equal(matches('folder:Projects', note('Projects/a.md')), true);
		assert.equal(matches('folder:Projects', note('Work/Projects/Sub/a.md')), true);
	});

	it('does not match a note that is only named like the folder', () => {
		assert.equal(matches('folder:Projects', note('Projects.md')), false);
		assert.equal(matches('folder:Projects', note('Work/MyProjects/a.md')), false);
	});

	it('accepts a path', () => {
		assert.equal(matches('folder:work/projects', note('Work/Projects/a.md')), true);
		assert.equal(matches('folder:work/projects', note('Projects/Work/a.md')), false);
	});

	it('accepts a quoted name with spaces', () => {
		assert.equal(matches('folder:"My Notes"', note('My Notes/a.md')), true);
	});

	it('matches nothing at the vault root', () => {
		assert.equal(matches('folder:Projects', note('a.md')), false);
	});
});

describe('is:todo', () => {
	it('matches notes with an open task', () => {
		assert.equal(matches('is:todo', note('a.md', [], true)), true);
		assert.equal(matches('is:todo', note('a.md', [], false)), false);
	});

	it('searches any other is: term as an ordinary word', () => {
		assert.equal(matches('is:done', note('is:done.md')), true);
		assert.equal(matches('is:done', note('a.md', [], true)), false);
	});
});

describe('excluding with a minus', () => {
	it('leaves out words, phrases, tags and folders', () => {
		assert.equal(matches('-draft', note('my draft.md')), false);
		assert.equal(matches('-draft', note('final.md')), true);
		assert.equal(matches('-"two words"', note('two words.md')), false);
		assert.equal(matches('-#ai', note('a.md', ['ai/claude'])), false);
		assert.equal(matches('-#ai', note('a.md', ['aim'])), true);
		assert.equal(matches('-folder:Archive', note('x/Archive/a.md')), false);
		assert.equal(matches('-folder:Archive', note('x/a.md')), true);
	});

	it('leaves out notes without open tasks with -is:todo', () => {
		assert.equal(matches('-is:todo', note('a.md', [], true)), false);
		assert.equal(matches('-is:todo', note('a.md', [], false)), true);
	});

	it('lets the exclusion win when a term is both included and excluded', () => {
		assert.equal(matches('is:todo -is:todo', note('a.md', [], true)), false);
	});

	it('only counts a minus at the start of a term', () => {
		assert.equal(matches('well-known', note('well-known.md')), true);
		assert.equal(matches('2026-12-18', note('2026-12-18.md')), true);
	});

	it('searches a quoted minus term as text', () => {
		assert.equal(matches('"-5"', note('-5.md')), true);
		assert.equal(matches('"-5"', note('5.md')), false);
	});

	it('searches a lone minus as a word', () => {
		assert.equal(parseQuery('-').include.length, 1);
	});
});

describe('combined searches', () => {
	const query = 'folder:Work -#ai -draft';

	it('needs all of them', () => {
		assert.equal(matches(query, note('Work/a.md', ['notes'])), true);
		assert.equal(matches(query, note('Work/a.md', ['ai'])), false);
		assert.equal(matches(query, note('Work/draft.md')), false);
		assert.equal(matches(query, note('Home/a.md')), false);
	});
});
