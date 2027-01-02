import type { FeatureDefinition } from '../core/feature';
import { appleNotesFeature } from './apple-notes';
import { browserLinkFeature } from './browser-link';
import { calendarViewFeature } from './calendar-view';
import { embedSizeFeature } from './embed-size';
import { emojiShortcodesFeature } from './emoji-shortcodes';
import { lastEditedFeature } from './last-edited';
import { linkedReferencesFeature } from './linked-references';
import { naturalDatesFeature } from './natural-dates';
import { noteListFeature } from './note-list';
import { remindersFeature } from './reminders';
import { textExpansionFeature } from './text-expansion';
import { performanceTimingFeature } from './performance-timing';
import { togglePropertiesFeature } from './toggle-properties';

/** Every feature, in the order shown in settings. Add new ones here. */
export const FEATURES: FeatureDefinition[] = [
	lastEditedFeature,
	linkedReferencesFeature,
	noteListFeature,
	togglePropertiesFeature,
	calendarViewFeature,
	emojiShortcodesFeature,
	naturalDatesFeature,
	textExpansionFeature,
	embedSizeFeature,
	browserLinkFeature,
	remindersFeature,
	appleNotesFeature,
	// For developers only: left out of production builds, so releases don't show it.
	...(__DEV__ ? [performanceTimingFeature] : []),
];
