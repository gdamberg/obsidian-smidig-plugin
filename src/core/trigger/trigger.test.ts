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
});
