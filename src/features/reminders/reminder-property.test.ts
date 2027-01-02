import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { propertyName, reminderLinks, withReminderLink } from './reminder-property';

const A = 'x-apple-reminderkit://REMCDReminder/AAA';
const B = 'x-apple-reminderkit://REMCDReminder/BBB';

describe('propertyName', () => {
	it('accepts letters, digits, dash and underscore, also non-English letters', () => {
		assert.equal(propertyName('påminnelser'), 'påminnelser');
		assert.equal(propertyName(' my-reminders_1 '), 'my-reminders_1');
	});
	it('falls back to the default for anything that would break the YAML key', () => {
		for (const bad of ['', '  ', 'a b', 'a:b', 'a#b', '- x', undefined, 5]) {
			assert.equal(propertyName(bad), 'reminders');
		}
	});
});

describe('reminderLinks', () => {
	it('reads a list, a single value, or nothing', () => {
		assert.deepEqual(reminderLinks([A, B]), [A, B]);
		assert.deepEqual(reminderLinks(A), [A]);
		assert.deepEqual(reminderLinks(undefined), []);
		assert.deepEqual(reminderLinks(null), []);
	});
	it('leaves out values that are not reminder links', () => {
		assert.deepEqual(reminderLinks([A, 'https://example.com', 3, null]), [A]);
	});
});

describe('withReminderLink', () => {
	it('starts a list, or adds to one', () => {
		assert.deepEqual(withReminderLink(undefined, A), [A]);
		assert.deepEqual(withReminderLink([A], B), [A, B]);
	});
	it('turns a single value into a list and keeps it', () => {
		assert.deepEqual(withReminderLink(A, B), [A, B]);
		assert.deepEqual(withReminderLink('some text', B), ['some text', B]);
	});
	it('does not add the same link twice', () => {
		assert.deepEqual(withReminderLink([A, B], A), [A, B]);
	});
	it('keeps an empty text property empty before adding', () => {
		assert.deepEqual(withReminderLink('', A), [A]);
	});
});
