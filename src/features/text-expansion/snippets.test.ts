import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	isValidKeyword,
	searchSnippets,
	Snippet,
	snippetProblem,
	validSnippets,
	withUniqueIds,
} from './snippets';

const s = (id: string, keyword: string, text = 'x'): Snippet => ({ id, keyword, text });

describe('isValidKeyword', () => {
	it('allows letters, numbers, dot, dash and underscore', () => {
		for (const ok of ['sig', 'my-sig_2.0', 'åpen']) assert.equal(isValidKeyword(ok), true);
	});
	it('rejects empty keywords and other characters', () => {
		for (const bad of ['', 'a b', 'a;b', ':x']) assert.equal(isValidKeyword(bad), false);
	});
});

describe('validSnippets', () => {
	it('drops invalid keywords and empty text', () => {
		const list = [s('1', 'ok'), s('2', 'a b'), s('3', ''), s('4', 'empty', '')];
		assert.deepEqual(validSnippets(list).map((x) => x.id), ['1']);
	});
	it('keeps the first of keywords that differ only in case', () => {
		const list = [s('1', 'Sig'), s('2', 'sig'), s('3', 'other')];
		assert.deepEqual(validSnippets(list).map((x) => x.id), ['1', '3']);
	});
});

describe('snippetProblem', () => {
	it('names why a snippet is ignored', () => {
		const list = [s('1', 'sig'), s('2', 'SIG'), s('3', 'a b'), s('4', 'empty', '')];
		const [ok, dup, bad, empty] = list as [Snippet, Snippet, Snippet, Snippet];
		assert.equal(snippetProblem(list, ok), null);
		assert.equal(snippetProblem(list, dup), 'duplicate');
		assert.equal(snippetProblem(list, bad), 'keyword');
		assert.equal(snippetProblem(list, empty), 'text');
	});
	it('agrees with validSnippets when the first duplicate has no text', () => {
		const list = [s('1', 'sig', ''), s('2', 'sig', 'Regards')];
		const [first, second] = list as [Snippet, Snippet];
		assert.equal(snippetProblem(list, first), 'text');
		assert.equal(snippetProblem(list, second), null);
		assert.deepEqual(validSnippets(list).map((x) => x.id), ['2']);
	});
});

describe('withUniqueIds', () => {
	it('keeps unique ids and replaces missing or repeated ones', () => {
		const list = [s('a', 'one'), s('a', 'two'), { keyword: 'three', text: 'x' } as Snippet];
		const ids = withUniqueIds(list).map((x) => x.id);
		assert.equal(ids[0], 'a');
		assert.equal(new Set(ids).size, 3);
		assert.ok(ids.every(Boolean));
	});
});

describe('searchSnippets', () => {
	const list = [s('1', 'signature'), s('2', 'design'), s('3', 'sig'), s('4', 'mail')];
	it('lists prefix matches first, then contains, alphabetically', () => {
		assert.deepEqual(searchSnippets(list, 'sig').map((x) => x.keyword), [
			'sig',
			'signature',
			'design',
		]);
	});
	it('lists everything for an empty query', () => {
		assert.equal(searchSnippets(list, '').length, 4);
	});
	it('ignores case and caps the results', () => {
		assert.equal(searchSnippets(list, 'SIG')[0]?.keyword, 'sig');
		assert.equal(searchSnippets(list, '', 2).length, 2);
	});
	it('returns nothing when nothing matches', () => {
		assert.deepEqual(searchSnippets(list, 'zzz'), []);
	});
});
