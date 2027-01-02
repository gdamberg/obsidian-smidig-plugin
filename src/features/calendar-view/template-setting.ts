import {
	AbstractInputSuggest,
	App,
	normalizePath,
	Notice,
	Setting,
	TFile,
} from 'obsidian';
import type { FeatureSettingsApi } from '../../core/feature';
import { DEFAULT_TEMPLATE } from './entry';

const FILE_NAME = 'Event template.md';

/**
 * The folder of the core Templates plugin, or '' if it is off or has none.
 * The setting lives on a core plugin, which has no public API.
 */
function templatesFolder(app: App): string {
	const internal = (
		app as unknown as {
			internalPlugins?: {
				getEnabledPluginById?(id: string): { options?: { folder?: string } } | null;
			};
		}
	).internalPlugins;
	const folder = internal?.getEnabledPluginById?.('templates')?.options?.folder;
	return normalizePath(folder?.trim() ?? '').replace(/^\/$/, '');
}

/** Suggests notes while typing a path, limited to the Templates folder when there is one. */
class TemplateSuggest extends AbstractInputSuggest<TFile> {
	constructor(
		app: App,
		private readonly input: HTMLInputElement,
		private readonly onPick: (path: string) => void,
	) {
		super(app, input);
	}

	getSuggestions(query: string): TFile[] {
		const folder = templatesFolder(this.app);
		const q = query.toLowerCase();
		return this.app.vault
			.getMarkdownFiles()
			.filter((f) => !folder || f.path.startsWith(`${folder}/`))
			.filter((f) => f.path.toLowerCase().includes(q))
			.sort((a, b) => a.path.localeCompare(b.path));
	}

	renderSuggestion(file: TFile, el: HTMLElement): void {
		el.setText(file.path);
	}

	selectSuggestion(file: TFile): void {
		this.input.value = file.path;
		this.onPick(file.path);
		this.close();
	}
}

async function ensureFolder(app: App, folder: string): Promise<void> {
	if (!folder || app.vault.getFolderByPath(folder)) return;
	await ensureFolder(app, folder.substring(0, folder.lastIndexOf('/')));
	await app.vault.createFolder(folder);
}

/** Creates the built-in template as a note, in the Templates folder if there is one. Returns its path. */
async function createTemplateNote(app: App): Promise<string> {
	const folder = templatesFolder(app);
	const path = normalizePath(folder ? `${folder}/${FILE_NAME}` : FILE_NAME);
	if (app.vault.getFileByPath(path)) {
		new Notice(`${path} already exists. Using it.`);
		return path;
	}
	await ensureFolder(app, folder);
	await app.vault.create(path, `${DEFAULT_TEMPLATE}\n`);
	new Notice(`Created ${path}.`);
	return path;
}

function help(): DocumentFragment {
	return createFragment((f) => {
		f.createDiv({
			text: 'Choose a note to use as the event template. Leave it empty to use the built-in template: a heading with the time and title, then bullets for attendees, location, URL and notes.',
		});

		const placeholders = f.createDiv({ cls: 'smidig-setting-help' });
		placeholders.createDiv({ text: 'Placeholders:' });
		const list = placeholders.createEl('ul');
		for (const [name, what] of [
			['{{time}}', 'the start time, or "All day"'],
			['{{title}}', 'the title'],
			['{{attendees}}', 'the other attendees'],
			['{{location}}', 'the location'],
			['{{meeting-link}}', 'a link to join the video call'],
			['{{url}}', 'the URL field of the event'],
			['{{notes}}', 'the notes of the event'],
		]) {
			const item = list.createEl('li');
			item.createEl('code', { text: name });
			item.appendText(`: ${what}`);
		}

		f.createDiv({
			cls: 'smidig-setting-help',
			text: 'A line whose placeholders are all empty is left out. Properties at the top of the note are ignored.',
		});
		f.createDiv({
			cls: 'smidig-setting-help',
			text: 'Select Create template note to copy the built-in template and start from it. The copy goes in your Templates folder if the core Templates plugin has one.',
		});
	});
}

/** The row for choosing, or creating, the note that is the event template. */
export function renderTemplateSetting(setting: Setting, api: FeatureSettingsApi): void {
	const { app } = api;
	setting.settingEl.addClass('smidig-setting-wide');
	setting.setDesc(help());

	setting.addText((text) => {
		const save = (path: string) => void api.set('templateFile', path.trim());
		text
			.setPlaceholder('Built-in template')
			.setValue(api.get('templateFile') as string)
			.onChange(save);
		new TemplateSuggest(app, text.inputEl, save);
	});

	setting.addButton((button) =>
		button.setButtonText('Create template note').onClick(() => {
			void createTemplateNote(app).then(async (path) => {
				await api.set('templateFile', path);
				const input = setting.controlEl.querySelector('input');
				if (input) input.value = path;
			});
		}),
	);
}
