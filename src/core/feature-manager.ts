import { Notice } from 'obsidian';
import type SmidigPlugin from '../main';
import { triggerConflicts } from './trigger/conflicts';
import type { Feature, FeatureDefinition } from './feature';

/** Owns the list of features and which of them are currently running. */
export class FeatureManager {
	private readonly running = new Map<string, Feature>();
	/** Trigger warnings already shown, so typing in a setting doesn't repeat one. */
	private warned = new Set<string>();

	constructor(
		private readonly plugin: SmidigPlugin,
		readonly definitions: FeatureDefinition[],
	) {}

	/** Starts every feature the user has switched on. */
	startEnabled(): void {
		for (const def of this.definitions) {
			if (this.isEnabled(def.id)) this.start(def);
		}
		this.warnAboutTriggers();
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
		this.warnAboutTriggers();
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
		this.warnAboutTriggers();
	}

	/** Tells the user when two switched-on features share a trigger. */
	private warnAboutTriggers(): void {
		const uses = this.definitions.flatMap((def) => {
			const state = this.plugin.settings.features[def.id];
			if (!def.trigger || !state?.enabled) return [];
			return [{ name: def.name, marker: def.trigger(state.settings as never) }];
		});
		const messages = triggerConflicts(uses);
		for (const message of messages) {
			if (!this.warned.has(message)) new Notice(message, 10000);
		}
		this.warned = new Set(messages);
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
