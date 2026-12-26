import type { FeatureDefinition } from '../core/feature';
import { intervalLogFeature } from './interval-log';
import { lastEditedFeature } from './last-edited';
import { ribbonIconFeature } from './ribbon-icon';
import { sampleCommandsFeature } from './sample-commands';
import { statusBarFeature } from './status-bar';

/** Every feature, in the order shown in settings. Add new ones here. */
export const FEATURES: FeatureDefinition[] = [
	lastEditedFeature,
	ribbonIconFeature,
	statusBarFeature,
	sampleCommandsFeature,
	intervalLogFeature,
];
