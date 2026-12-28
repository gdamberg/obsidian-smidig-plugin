import type { FeatureDefinition } from '../core/feature';
import { calendarViewFeature } from './calendar-view';
import { lastEditedFeature } from './last-edited';
import { linkedReferencesFeature } from './linked-references';
import { noteListFeature } from './note-list';
import { performanceTimingFeature } from './performance-timing';
import { togglePropertiesFeature } from './toggle-properties';

/** Every feature, in the order shown in settings. Add new ones here. */
export const FEATURES: FeatureDefinition[] = [
	lastEditedFeature,
	linkedReferencesFeature,
	noteListFeature,
	togglePropertiesFeature,
	calendarViewFeature,
	performanceTimingFeature,
];
