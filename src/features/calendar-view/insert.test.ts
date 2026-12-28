import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Entry } from './entry';
import { insertEntry, InsertOptions } from './insert';

const options: InsertOptions = {
	heading: 'Meetings',
	level: 2,
	placement: 'end',
	orderByTime: true,
};

function entry(time: string, minutes: number): Entry {
	return { text: `### ${time} Meet`, minutes };
}

const NOTE = [
	'# Day',
	'',
	'## Meetings',
	'',
	'### 09:00 Meet',
	'- a',
	'',
	'### 14:00 Meet',
	'- b',
	'',
	'## Notes',
	'',
	'hello',
	'',
].join('\n');

describe('insertEntry with a section', () => {
	it('creates the section in an empty note', () => {
		assert.equal(
			insertEntry('', entry('10:00', 600), options),
			'## Meetings\n\n### 10:00 Meet\n',
		);
	});

	it('creates the section at the end of a note that has none', () => {
		assert.equal(
			insertEntry('# Day\n\nText\n', entry('10:00', 600), options),
			'# Day\n\nText\n\n## Meetings\n\n### 10:00 Meet\n',
		);
	});

	it('uses the heading level that was set when it creates the section', () => {
		assert.equal(
			insertEntry('', entry('10:00', 600), { ...options, level: 3 }),
			'### Meetings\n\n### 10:00 Meet\n',
		);
	});

	it('puts an entry in time order', () => {
		assert.equal(
			insertEntry(NOTE, entry('11:00', 660), options),
			NOTE.replace('### 14:00 Meet', '### 11:00 Meet\n\n### 14:00 Meet'),
		);
	});

	it('puts a late entry after the others and keeps it inside the section', () => {
		const result = insertEntry(NOTE, entry('16:00', 960), options);
		assert.equal(
			result,
			NOTE.replace('- b\n', '- b\n\n### 16:00 Meet\n'),
		);
		assert.ok(result.indexOf('16:00') < result.indexOf('## Notes'));
	});

	it('puts an all-day entry first', () => {
		const result = insertEntry(NOTE, { text: '### All day Meet', minutes: -1 }, options);
		assert.ok(result.indexOf('All day') < result.indexOf('09:00'));
	});

	it('puts an entry at the top of the section when asked to', () => {
		const result = insertEntry(NOTE, entry('16:00', 960), {
			...options,
			orderByTime: false,
			placement: 'top',
		});
		assert.ok(result.indexOf('16:00') < result.indexOf('09:00'));
	});

	it('puts an entry at the end of the section when time order is off', () => {
		const result = insertEntry(NOTE, entry('08:00', 480), {
			...options,
			orderByTime: false,
		});
		assert.ok(result.indexOf('08:00') > result.indexOf('14:00'));
		assert.ok(result.indexOf('08:00') < result.indexOf('## Notes'));
	});

	it('fills an empty section', () => {
		assert.equal(
			insertEntry('## Meetings\n\n## Notes\n', entry('10:00', 600), options),
			'## Meetings\n\n### 10:00 Meet\n\n## Notes\n',
		);
	});

	it('handles a section that is the last line without a newline', () => {
		assert.equal(
			insertEntry('## Meetings', entry('10:00', 600), options),
			'## Meetings\n\n### 10:00 Meet',
		);
	});
});

describe('insertEntry without a section', () => {
	const none = { ...options, heading: '' };

	it('adds the entry at the end', () => {
		assert.equal(
			insertEntry('Text\n', entry('10:00', 600), none),
			'Text\n\n### 10:00 Meet\n',
		);
	});

	it('adds the entry below the properties when placed at the top', () => {
		assert.equal(
			insertEntry('---\ntitle: x\n---\nText\n', entry('10:00', 600), {
				...none,
				placement: 'top',
				orderByTime: false,
			}),
			'---\ntitle: x\n---\n\n### 10:00 Meet\n\nText\n',
		);
	});

	it('fills an empty note', () => {
		assert.equal(
			insertEntry('', entry('10:00', 600), none),
			'### 10:00 Meet\n',
		);
	});
});
