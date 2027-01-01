import { debounce, setIcon, Setting } from 'obsidian';
import type { FeatureSettingsApi } from '../../core/feature';
import { newSnippetId, Snippet, snippetProblem, withUniqueIds } from './snippets';

const CLS = 'smidig-snippets';

function help(): DocumentFragment {
	return createFragment((f) => {
		f.createDiv({
			text: 'Type the trigger and a keyword to insert the text. A keyword is one word of letters, numbers, dots, dashes and underscores. It is matched without regard to case, and if two snippets share one, only the first is used.',
		});
		const list = f.createDiv({ cls: 'smidig-setting-help' }).createEl('ul');
		for (const [term, what] of [
			['{{date}}', 'today, in the date format'],
			['{{time}}', 'the time now, in the time format'],
			['{{title}}', 'the name of the open note'],
			['$0', 'where the cursor goes after the text is inserted'],
		]) {
			const item = list.createEl('li');
			item.createEl('code', { text: term });
			item.appendText(`: ${what}`);
		}
	});
}

/** Rows for the user's snippets: a keyword and a multi-line text each. */
export function renderSnippets(setting: Setting, api: FeatureSettingsApi): void {
	setting.settingEl.addClass('smidig-setting-wide');
	setting.setName('Snippets').setDesc(help());

	const list = setting.controlEl.createDiv({ cls: CLS });
	// One list for the whole row, as in the note list's filters: edits change
	// it in place, Add and Delete replace it, every save writes this list.
	let current = withUniqueIds(api.get('snippets') as Snippet[]);
	const write = () => api.set('snippets', current.map((s) => ({ ...s })));
	const saveLater = debounce(() => void write(), 400);
	const saveNow = () => {
		saveLater.cancel();
		return write();
	};

	const draw = () => {
		list.empty();
		const marks: (() => void)[] = [];
		const mark = () => marks.forEach((m) => m());

		for (const snippet of current) {
			const row = list.createDiv({ cls: `${CLS}-row` });
			const keyword = row.createEl('input', {
				type: 'text',
				placeholder: 'Keyword',
				value: snippet.keyword,
			});
			const text = row.createEl('textarea', {
				placeholder: 'Text',
				attr: { rows: '3' },
			});
			text.value = snippet.text;

			marks.push(() => {
				const problem = snippetProblem(current, snippet);
				keyword.toggleClass('mod-error', problem === 'keyword' || problem === 'duplicate');
				text.toggleClass('mod-error', problem === 'text');
				const reason =
					problem === 'keyword'
						? 'Use letters, numbers, dots, dashes and underscores only. This snippet is ignored.'
						: problem === 'duplicate'
							? 'Another snippet has this keyword. This one is ignored.'
							: problem === 'text'
								? 'Add the text. This snippet is ignored.'
								: '';
				row.setAttr('title', reason);
			});

			const update = () => {
				snippet.keyword = keyword.value.trim();
				snippet.text = text.value;
				mark();
				saveLater();
			};
			keyword.addEventListener('input', update);
			text.addEventListener('input', update);

			const remove = row.createDiv({
				cls: 'clickable-icon',
				attr: { 'aria-label': 'Delete snippet' },
			});
			setIcon(remove, 'trash-2');
			remove.addEventListener('click', () => {
				current = current.filter((s) => s.id !== snippet.id);
				void saveNow().then(draw);
			});
		}
		mark();

		new Setting(list).addButton((button) =>
			button.setButtonText('Add snippet').onClick(() => {
				current = [...current, { id: newSnippetId(), keyword: '', text: '' }];
				void saveNow().then(draw);
			}),
		);
	};
	draw();
}
