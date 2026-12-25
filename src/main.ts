import { Plugin } from 'obsidian';
import { FeatureManager } from './core/feature-manager';
import { SmidigSettingTab } from './core/settings-tab';
import { FEATURES } from './features';
import { resolveSettings, SmidigSettings } from './settings';

/** Plugin lifecycle only. Feature logic lives in `src/features/`. */
export default class SmidigPlugin extends Plugin {
	settings!: SmidigSettings;
	features!: FeatureManager;

	async onload() {
		this.settings = resolveSettings(
			(await this.loadData()) as Partial<SmidigSettings> | null,
			FEATURES,
		);
		this.features = new FeatureManager(this, FEATURES);
		this.features.startEnabled();
		this.addSettingTab(new SmidigSettingTab(this.app, this));
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
