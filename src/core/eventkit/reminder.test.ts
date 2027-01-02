import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { reminderLink } from './reminder';

describe('reminderLink', () => {
	it('builds the Reminders link from an id', () => {
		assert.equal(
			reminderLink('ABC-123'),
			'x-apple-reminderkit://REMCDReminder/ABC-123',
		);
	});
	it('keeps a link it is given', () => {
		assert.equal(
			reminderLink('x-apple-reminderkit://REMCDReminder/ABC'),
			'x-apple-reminderkit://REMCDReminder/ABC',
		);
	});
});
