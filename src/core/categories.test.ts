import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CATEGORIES, groupByCategory } from './categories';

const item = (id: string, category?: string) => ({ id, name: id, category });

describe('groupByCategory', () => {
	it('groups in the category order and sorts the items by name inside a group', () => {
		const groups = groupByCategory([
			item('c', 'Writing'),
			item('b', 'Sidebar and views'),
			item('a', 'Writing'),
			item('d', 'Developer'),
		]);
		assert.deepEqual(
			groups.map((g) => [g.heading, g.items.map((i) => i.id)]),
			[
				['Sidebar and views', ['b']],
				['Writing', ['a', 'c']],
				['Developer', ['d']],
			],
		);
	});

	it('puts items without a known category last, under Other', () => {
		const groups = groupByCategory([item('a'), item('b', 'Nonsense'), item('c', 'Writing')]);
		assert.deepEqual(
			groups.map((g) => [g.heading, g.items.map((i) => i.id)]),
			[
				['Writing', ['c']],
				['Other', ['a', 'b']],
			],
		);
	});

	it('sorts without regard to case', () => {
		const groups = groupByCategory([item('banana', 'Writing'), item('Apple', 'Writing'), item('cherry', 'Writing')]);
		assert.deepEqual(groups[0]?.items.map((i) => i.id), ['Apple', 'banana', 'cherry']);
	});

	it('leaves out empty groups, and gives nothing for no items', () => {
		assert.deepEqual(groupByCategory([]), []);
		assert.equal(groupByCategory([item('a', 'Developer')]).length, 1);
	});

	it('has the headings in sentence case', () => {
		for (const heading of CATEGORIES) {
			assert.equal(heading.slice(1), heading.slice(1).toLowerCase());
		}
	});
});
