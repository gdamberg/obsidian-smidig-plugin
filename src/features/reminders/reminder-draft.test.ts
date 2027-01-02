import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { noteLink, notesWithSource, splitSelection } from './reminder-draft';

describe('splitSelection', () => {
	it('uses the first line as the title and the rest as notes', () => {
		assert.deepEqual(splitSelection('Call Anna\nabout the contract\nbefore noon'), {
			title: 'Call Anna',
			notes: 'about the contract\nbefore noon',
		});
	});

	it('removes a list, task, number, quote or heading marker from the title', () => {
		for (const line of ['- Call Anna', '* Call Anna', '+ Call Anna', '1. Call Anna', '2) Call Anna', '- [ ] Call Anna', '- [x] Call Anna', '> Call Anna', '## Call Anna']) {
			assert.equal(splitSelection(line).title, 'Call Anna', line);
		}
	});

	it('keeps a leading year or a long number, which is not a list number', () => {
		assert.equal(splitSelection('2025. Renew passport').title, '2025. Renew passport');
		assert.equal(splitSelection('12) Call Anna').title, 'Call Anna');
	});

	it('skips blank lines at the start and handles Windows line breaks', () => {
		assert.deepEqual(splitSelection('\n\r\n  Call Anna\r\nlater'), { title: 'Call Anna', notes: 'later' });
	});

	it('cuts a long first line at a word and keeps the full line in the notes', () => {
		const long = `${'word '.repeat(40)}end`;
		const { title, notes } = splitSelection(long);
		assert.ok(title.length <= 121 && title.endsWith('…'));
		assert.ok(!title.slice(0, -1).endsWith(' '));
		assert.equal(notes, long);
	});

	it('has an empty title for an empty selection', () => {
		assert.deepEqual(splitSelection('  \n '), { title: '', notes: '' });
	});
});

describe('noteLink', () => {
	it('encodes the vault and the path, and drops the extension', () => {
		assert.equal(
			noteLink('My vault', 'Projects/Plan & ideas.md'),
			'obsidian://open?vault=My%20vault&file=Projects%2FPlan%20%26%20ideas',
		);
	});

	it('encodes characters that would break the link', () => {
		assert.equal(noteLink('v', 'a#b?c%d.md'), 'obsidian://open?vault=v&file=a%23b%3Fc%25d');
	});
});

describe('notesWithSource', () => {
	it('adds the source and the link after the notes, or alone', () => {
		assert.equal(
			notesWithSource('more', 'Plan', 'obsidian://open?vault=v&file=Plan'),
			'more\n\nFrom the note: Plan\nobsidian://open?vault=v&file=Plan',
		);
		assert.equal(
			notesWithSource('', 'Plan', 'obsidian://open?vault=v&file=Plan'),
			'From the note: Plan\nobsidian://open?vault=v&file=Plan',
		);
	});
});
