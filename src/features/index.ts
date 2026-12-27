import type { FeatureDefinition } from '../core/feature';
import { lastEditedFeature } from './last-edited';
import { linkedReferencesFeature } from './linked-references';
import { togglePropertiesFeature } from './toggle-properties';

/** Every feature, in the order shown in settings. Add new ones here. */
export const FEATURES: FeatureDefinition[] = [
	lastEditedFeature,
	linkedReferencesFeature,
	togglePropertiesFeature,
];
