import { defineFeature, Feature } from '../../core/feature';
import { DEFAULT_DATE_FORMAT, DEFAULT_TIME_FORMAT } from './expand';
import { renderSnippets } from './snippets-setting';
import type { Snippet } from './snippets';
import { TextSuggest } from './suggest';
import { DEFAULT_TRIGGER, textSpec } from './trigger';

interface TextExpansionSettings {
	trigger: string;
	dateFormat: string;
	timeFormat: string;
	snippets: Snippet[];
}

class TextExpansionFeature extends Feature<TextExpansionSettings> {
	onload() {
		this.addEditorSuggest(
			'text-expansion',
			new TextSuggest(this.app, () => ({
				trigger: this.settings.trigger,
				timeFormat: this.settings.timeFormat,
				dateFormat: this.settings.dateFormat,
				snippets: this.settings.snippets,
			})),
		);
	}
}

export const textExpansionFeature = defineFeature<TextExpansionSettings>({
	id: 'text-expansion',
	category: 'Writing',
	name: 'Text expansion',
	description:
		'Type ;; and a keyword, like ;;sig, to insert a snippet of your own text.',
	trigger: (settings) => textSpec(settings.trigger).marker,
	defaultSettings: {
		trigger: DEFAULT_TRIGGER,
		dateFormat: DEFAULT_DATE_FORMAT,
		timeFormat: DEFAULT_TIME_FORMAT,
		snippets: [],
	},
	settings: [
		{
			name: 'Trigger',
			desc: 'The text that starts a snippet. Use one to three characters, with no spaces, letters or numbers. It must come at the start of a line or after a space. An invalid value falls back to ;;. Use a different trigger from your other features, or Smidig shows a warning.',
			control: { type: 'text', key: 'trigger', placeholder: DEFAULT_TRIGGER },
		},
		{
			name: 'Date format',
			desc: 'How {{date}} is written, using moment format tokens like YYYY-MM-DD, DD.MM.YYYY or dddd D MMMM. Put literal text in brackets, like [week] W. An empty value uses YYYY-MM-DD.',
			control: { type: 'text', key: 'dateFormat', placeholder: DEFAULT_DATE_FORMAT },
		},
		{
			name: 'Time format',
			desc: 'How {{time}} is written, using moment format tokens like HH:mm or h:mm A. An empty value uses HH:mm.',
			control: { type: 'text', key: 'timeFormat', placeholder: DEFAULT_TIME_FORMAT },
		},
		{
			type: 'group',
			heading: 'Snippets',
			items: [
				{
					name: 'Snippets',
					render: (setting, _group, api) => renderSnippets(setting, api),
				},
			],
		},
	],
	create: (ctx) => new TextExpansionFeature(ctx),
});
