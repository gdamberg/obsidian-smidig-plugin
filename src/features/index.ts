import type { FeatureDefinition } from '../core/feature';
import { lastEditedFeature } from './last-edited';

/** Every feature, in the order shown in settings. Add new ones here. */
export const FEATURES: FeatureDefinition[] = [lastEditedFeature];
