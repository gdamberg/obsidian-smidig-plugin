import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findTrigger, TriggerSpec } from './trigger';

const spec: TriggerSpec = { marker: ':', queryChars: 'a-z0-9_+\\-', minChars: 2 };

describe('findTrigger', () => {
	it('matches at line start', () => {
		assert.deepEqual(findTrigger(':smi', spec), { start: 0, query: 'smi' });
	});
	it('matches after whitespace', () => {
		assert.deepEqual(findTrigger('hi :sm', spec), { start: 3, query: 'sm' });
		assert.deepEqual(findTrigger('hi\t:sm', spec), { start: 3, query: 'sm' });
	});
	it('needs at least minChars after the marker', () => {
		assert.equal(findTrigger(':s', spec), null);
		assert.equal(findTrigger(':', spec), null);
	});
	it('does not match after other characters', () => {
		assert.equal(findTrigger('a:sm', spec), null);
		assert.equal(findTrigger('10:30', spec), null);
		assert.equal(findTrigger('https://x', spec), null);
	});
	it('stops at characters outside the query set', () => {
		assert.equal(findTrigger(':smile:', spec), null);
		assert.equal(findTrigger(':sm ile', spec), null);
	});
	it('allows + and - in the query', () => {
		assert.equal(findTrigger(':+1', spec)?.query, '+1');
		assert.equal(findTrigger(':x-y', spec)?.query, 'x-y');
	});
	it('works with an empty marker', () => {
		const bare: TriggerSpec = { marker: '', queryChars: 'a-z', minChars: 2 };
		assert.deepEqual(findTrigger('say brb', bare), { start: 4, query: 'brb' });
	});
	describe('multi-word queries', () => {
		const multi: TriggerSpec = {
			marker: '@',
			queryChars: 'a-z',
			minChars: 2,
			allowSpaces: true,
			maxLength: 12,
		};
		it('keeps spaces in the query when allowed', () => {
			assert.equal(findTrigger('x @next friday', multi)?.query, 'next friday');
			assert.equal(findTrigger('@today ', multi)?.query, 'today ');
		});
		it('does not start a query with a space', () => {
			assert.equal(findTrigger('lunch @ noon', multi), null);
		});
		it('does not allow spaces by default', () => {
			assert.equal(findTrigger('@next friday', spec), null);
		});
		it('stops matching past maxLength', () => {
			assert.equal(findTrigger('@aaaaaaaaaaaaa', multi), null);
			assert.equal(findTrigger('@aaaaaaaaaaaa', multi)?.query.length, 12);
		});
		it('counts minChars without surrounding spaces', () => {
			assert.equal(findTrigger('@ a ', multi), null);
		});
		it('allows letters beyond ASCII with \\p{L}', () => {
			const uni = { marker: ';;', queryChars: '\\p{L}', minChars: 0 };
			assert.equal(findTrigger(';;åpen', uni)?.query, 'åpen');
			assert.equal(findTrigger(';;', uni)?.query, '');
		});
		it('escapes a marker that is a regex character', () => {
			const dollar = { ...multi, marker: '$[' };
			assert.deepEqual(findTrigger('a $[to', dollar), { start: 2, query: 'to' });
		});
	});
});
