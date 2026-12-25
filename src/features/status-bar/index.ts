import { defineFeature, Feature } from '../../core/feature';

interface StatusBarSettings {
	text: string;
}

class StatusBarFeature extends Feature<StatusBarSettings> {
	private itemEl?: HTMLElement;

	onload() {
		this.itemEl = this.addStatusBarItem();
		this.itemEl.setText(this.settings.text);
	}

	onSettingsChange() {
		this.itemEl?.setText(this.settings.text);
	}
}

export const statusBarFeature = defineFeature<StatusBarSettings>({
	id: 'status-bar',
	name: 'Status bar',
	description: 'Shows custom text in the status bar.',
	defaultEnabled: true,
	defaultSettings: { text: 'Status bar text' },
	settings: [
		{
			name: 'Status bar text',
			desc: 'Shown in the status bar. Not shown on mobile.',
			control: { type: 'text', key: 'text' },
		},
	],
	create: (ctx) => new StatusBarFeature(ctx),
});
