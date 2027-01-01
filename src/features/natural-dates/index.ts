import { defineFeature, Feature } from '../../core/feature';
import { DEFAULT_FORMAT } from './format';
import { DEFAULT_TRIGGER } from './suggest';
import { DateSuggest } from './suggest';

interface NaturalDatesSettings {
	trigger: string;
	format: string;
}

class NaturalDatesFeature extends Feature<NaturalDatesSettings> {
	onload() {
		this.addEditorSuggest(
			'natural-dates',
			new DateSuggest(this.app, () => ({
				trigger: this.settings.trigger,
				format: this.settings.format,
			})),
		);
	}
}

export const naturalDatesFeature = defineFeature<NaturalDatesSettings>({
	id: 'natural-dates',
	name: 'Natural dates',
	description:
		'Type @today, @tomorrow or @next friday to insert that date.',
	defaultSettings: { trigger: DEFAULT_TRIGGER, format: DEFAULT_FORMAT },
	settings: [
		{
			name: 'Trigger',
			desc: 'The text that starts a date, one to three characters without spaces. It has to come at the start of a line or after a space. Invalid values use @. Use a different trigger from the other features.',
			control: { type: 'text', key: 'trigger', placeholder: DEFAULT_TRIGGER },
		},
		{
			name: 'Date format',
			desc: 'How the date is written, with moment format tokens, such as YYYY-MM-DD, DD.MM.YYYY or dddd D MMMM. Put literal text in brackets, like [week] W. An empty value uses YYYY-MM-DD.',
			control: { type: 'text', key: 'format', placeholder: DEFAULT_FORMAT },
		},
	],
	create: (ctx) => new NaturalDatesFeature(ctx),
});
