import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { partsFromNote, partsFromSelection } from './note-parts';

describe('partsFromSelection', () => {
	it('uses the first line as the title and the rest as the body', () => {
		assert.deepEqual(partsFromSelection('Plan\n\n- a\n- b'), { title: 'Plan', body: '- a\n- b' });
	});

	it('removes a list, task, quote or heading marker from the title only', () => {
		for (const line of ['- Plan', '1. Plan', '- [ ] Plan', '> Plan', '## Plan']) {
			assert.equal(partsFromSelection(`${line}\n- keep`).title, 'Plan', line);
		}
		assert.equal(partsFromSelection('Plan\n- keep').body, '- keep');
	});

	it('has an empty title and body for an empty selection', () => {
		assert.deepEqual(partsFromSelection(' \n '), { title: '', body: '' });
	});
});

describe('partsFromNote', () => {
	it('uses the note name as the title and leaves out the properties', () => {
		assert.deepEqual(partsFromNote('Plan', '---\ntags: a\n---\n\n# Goals\ntext\n'), {
			title: 'Plan',
			body: '# Goals\ntext',
		});
	});

	it('keeps all the text of a note without properties, also a rule at the top', () => {
		assert.deepEqual(partsFromNote('Plan', 'one\n\ntwo'), { title: 'Plan', body: 'one\n\ntwo' });
		assert.equal(partsFromNote('Plan', '---\nnot closed\ntext').body, '---\nnot closed\ntext');
	});

	it('drops a first heading that repeats the note name, in any case', () => {
		assert.deepEqual(partsFromNote('Plan', '# Plan\n\ntext'), { title: 'Plan', body: 'text' });
		assert.equal(partsFromNote('Plan', '---\na: 1\n---\n# plan #\ntext').body, 'text');
	});

	it('keeps a first heading that differs from the name, or is not the first line', () => {
		assert.equal(partsFromNote('Plan', '# Goals\ntext').body, '# Goals\ntext');
		assert.equal(partsFromNote('Plan', 'text\n# Plan').body, 'text\n# Plan');
		assert.equal(partsFromNote('Plan', '## Plan\ntext').body, '## Plan\ntext');
	});

	it('handles an empty note', () => {
		assert.deepEqual(partsFromNote('Plan', ''), { title: 'Plan', body: '' });
	});
});
