import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { expand, ExpandContext } from './expand';

const ctx: ExpandContext = {
	now: new Date(2027, 0, 2, 9, 5),
	title: 'My note',
	dateFormat: 'YYYY-MM-DD',
	timeFormat: 'HH:mm',
};

describe('expand', () => {
	it('fills in date, time and title', () => {
		assert.deepEqual(expand('{{date}} {{time}} {{title}}', ctx), {
			text: '2027-01-02 09:05 My note',
			cursor: null,
		});
	});
	it('uses the given formats, and defaults when empty', () => {
		const custom = { ...ctx, dateFormat: 'DD.MM.YYYY', timeFormat: 'h:mm A' };
		assert.equal(expand('{{date}} {{time}}', custom).text, '02.01.2027 9:05 AM');
		const empty = { ...ctx, dateFormat: '', timeFormat: ' ' };
		assert.equal(expand('{{date}} {{time}}', empty).text, '2027-01-02 09:05');
	});
	it('puts the cursor at $0, also in multi-line text', () => {
		const result = expand('Hi\nBye $0\n-- {{title}}', ctx);
		assert.equal(result.text, 'Hi\nBye \n-- My note');
		assert.equal(result.cursor, 7);
	});
	it('counts the cursor after earlier placeholders are filled in', () => {
		assert.equal(expand('{{date}}: $0', ctx).cursor, 12);
	});
	it('uses the first $0 and removes the rest', () => {
		assert.deepEqual(expand('a$0b$0c', ctx), { text: 'abc', cursor: 1 });
	});
	it('does not expand inserted values again', () => {
		const tricky = { ...ctx, title: '$0 {{date}} $& $1' };
		assert.deepEqual(expand('[{{title}}]', tricky), {
			text: '[$0 {{date}} $& $1]',
			cursor: null,
		});
	});
	it('leaves unknown placeholders and other text alone', () => {
		assert.equal(expand('{{name}} $1 {date} $', ctx).text, '{{name}} $1 {date} $');
	});
	it('handles an empty title', () => {
		assert.equal(expand('[{{title}}]', { ...ctx, title: '' }).text, '[]');
	});
});
