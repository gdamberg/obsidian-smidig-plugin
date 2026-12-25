import type { FeatureDefinition } from './core/feature';

/** Saved state of one feature. */
export interface FeatureState {
	enabled: boolean;
	/** The feature's own settings. Empty for toggle-only features. */
	settings: object;
}

/** The settings this plugin saves to `data.json`. */
export interface SmidigSettings {
	features: Record<string, FeatureState>;
}

/**
 * Builds the settings from saved data. Each known feature gets its defaults
 * filled in, so adding a feature or a setting never breaks an old `data.json`.
 * State for unknown feature ids is kept, in case a feature comes back.
 */
export function resolveSettings(
	saved: Partial<SmidigSettings> | null,
	definitions: FeatureDefinition[],
): SmidigSettings {
	const features: Record<string, FeatureState> = { ...saved?.features };

	for (const def of definitions) {
		const prev = features[def.id];
		features[def.id] = {
			enabled: prev?.enabled ?? def.defaultEnabled ?? false,
			settings: { ...def.defaultSettings, ...prev?.settings },
		};
	}

	return { features };
}
