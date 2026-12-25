import type SmidigPlugin from '../main';
import type { Feature, FeatureDefinition } from './feature';

/** Owns the list of features and which of them are currently running. */
export class FeatureManager {
	private readonly running = new Map<string, Feature>();

	constructor(
		private readonly plugin: SmidigPlugin,
		readonly definitions: FeatureDefinition[],
	) {}

	/** Starts every feature the user has switched on. */
	startEnabled(): void {
		for (const def of this.definitions) {
			if (this.isEnabled(def.id)) this.start(def);
		}
	}

	isEnabled(id: string): boolean {
		return this.plugin.settings.features[id]?.enabled ?? false;
	}

	/** The running instance, or undefined while the feature is off. */
	get(id: string): Feature | undefined {
		return this.running.get(id);
	}

	async setEnabled(id: string, enabled: boolean): Promise<void> {
		const def = this.definitions.find((d) => d.id === id);
		const state = this.plugin.settings.features[id];
		if (!def || !state) return;

		state.enabled = enabled;
		await this.plugin.saveSettings();

		if (enabled) this.start(def);
		else this.stop(id);
	}

	getSetting(id: string, key: string): unknown {
		const settings = this.plugin.settings.features[id]?.settings;
		return (settings as Record<string, unknown> | undefined)?.[key];
	}

	async setSetting(id: string, key: string, value: unknown): Promise<void> {
		const settings = this.plugin.settings.features[id]?.settings;
		if (!settings) return;
		(settings as Record<string, unknown>)[key] = value;
		await this.plugin.saveSettings();
		this.running.get(id)?.onSettingsChange?.();
	}

	private start(def: FeatureDefinition): void {
		if (this.running.has(def.id)) return;
		const state = this.plugin.settings.features[def.id];
		if (!state) return;

		try {
			const feature = def.create({
				plugin: this.plugin,
				app: this.plugin.app,
				settings: state.settings as never,
				saveSettings: () => this.plugin.saveSettings(),
			});
			this.running.set(def.id, feature);
			this.plugin.addChild(feature);
		} catch (error) {
			this.running.delete(def.id);
			console.error(`Smidig: failed to start feature "${def.id}"`, error);
		}
	}

	private stop(id: string): void {
		const feature = this.running.get(id);
		if (!feature) return;
		this.running.delete(id);
		this.plugin.removeChild(feature);
	}
}
