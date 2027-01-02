import { debounce, setIcon, Setting } from 'obsidian';
import type { FeatureSettingsApi } from '../../core/feature';
import type { NamedFilter } from './notes';

const CLS = 'smidig-notelist-filters';

function help(): DocumentFragment {
	return createFragment((f) => {
		f.createDiv({
			text: 'Add your own chips to the note list. Each has a name, shown as the label on the chip, and a search. A chip that is on narrows the list, together with the other chips and the search box.',
		});

		const terms = f.createDiv({ cls: 'smidig-setting-help' });
		terms.createDiv({ text: 'Write the search as in the search box:' });
		const list = terms.createEl('ul');
		for (const [term, what] of [
			['words', 'notes whose title or path contains the text'],
			['"two words"', 'the same, as one phrase'],
			['#tag', 'notes with that tag, and its nested tags. #project also matches #project/alpha'],
			['folder:name', 'notes in a folder with that name anywhere in the path, and its subfolders. Quote names with spaces: folder:"My Notes"'],
			['is:todo', 'notes with at least one open task'],
			['-term', 'a minus in front leaves matching notes out, for example -#ai or -folder:Archive'],
		]) {
			const item = list.createEl('li');
			item.createEl('code', { text: term });
			item.appendText(`: ${what}`);
		}

		const examples = f.createDiv({ cls: 'smidig-setting-help' });
		examples.createDiv({ text: 'Examples:' });
		const samples = examples.createEl('ul');
		for (const [name, search] of [
			['Work', '#work folder:Projects'],
			['Not AI', '-#ai'],
			['Open work', 'is:todo folder:Work'],
			['Finished', '-is:todo #project'],
		]) {
			const item = samples.createEl('li');
			item.appendText(`${name}: `);
			item.createEl('code', { text: search });
		}

		f.createDiv({
			cls: 'smidig-setting-help',
			text: 'A filter without a name has no chip yet. An empty search matches every note. Deleting a filter that is on turns it off.',
		});
	});
}

/** Rows for the user's own filter chips: a name and a search each. */
export function renderNamedFilters(
	setting: Setting,
	api: FeatureSettingsApi,
): void {
	setting.settingEl.addClass('smidig-setting-wide');
	setting.setName('Named filters').setDesc(help());

	const list = setting.controlEl.createDiv({ cls: CLS });
	// One list for the whole row. Edits change it in place, Add and Delete
	// replace it, and every save writes this list, so no save can bring back
	// an older one.
	let current = (api.get('filters') as NamedFilter[]).map((f) => ({ ...f }));
	const write = () => api.set('filters', current.map((f) => ({ ...f })));
	const saveLater = debounce(() => void write(), 400);
	/** Saves now, and drops any save that is still waiting. */
	const saveNow = () => {
		saveLater.cancel();
		return write();
	};

	const draw = () => {
		list.empty();
		for (const filter of current) {
			const row = list.createDiv({ cls: `${CLS}-row` });
			const name = row.createEl('input', {
				type: 'text',
				placeholder: 'Name',
				value: filter.name,
			});
			const search = row.createEl('input', {
				type: 'text',
				placeholder: 'Search',
				value: filter.search,
			});
			const update = () => {
				filter.name = name.value;
				filter.search = search.value;
				saveLater();
			};
			name.addEventListener('input', update);
			search.addEventListener('input', update);
			const remove = row.createDiv({
				cls: 'clickable-icon',
				attr: { 'aria-label': 'Delete filter' },
			});
			setIcon(remove, 'trash-2');
			remove.addEventListener('click', () => {
				current = current.filter((f) => f.id !== filter.id);
				const on = (api.get('namedOn') as string[]).filter((id) => id !== filter.id);
				void api.set('namedOn', on).then(saveNow).then(draw);
			});
		}
		new Setting(list).addButton((button) =>
			button.setButtonText('Add filter').onClick(() => {
				const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
				current = [...current, { id, name: '', search: '' }];
				void saveNow().then(draw);
			}),
		);
	};
	draw();
}
