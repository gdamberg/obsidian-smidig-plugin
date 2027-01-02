import { Notice } from 'obsidian';
import { defineFeature, Feature } from '../../core/feature';
import {
	resetTimings,
	setTimingEnabled,
	writeTimingReport,
} from '../../core/timing';

/**
 * For testing on a big vault: while it is on, the note list and linked
 * references record how long their updates take. Other features measure
 * through `core/timing`, so they don't depend on this one.
 */
class PerformanceTimingFeature extends Feature {
	onload() {
		resetTimings();
		setTimingEnabled(true);
		this.register(() => setTimingEnabled(false));

		this.addCommand({
			id: 'show-performance-timings',
			name: 'Show performance timings',
			callback: () => {
				// Milliseconds. p95 is the time that 95 out of 100 runs stay under.
				if (writeTimingReport() === 0) {
					new Notice('No timings yet.');
					return;
				}
				new Notice('Timings are in the developer console.');
			},
		});
		this.addCommand({
			id: 'reset-performance-timings',
			name: 'Reset performance timings',
			callback: () => {
				resetTimings();
				new Notice('Timings cleared.');
			},
		});
	}
}

// Marked pure so the bundler can drop the whole feature from production builds.
export const performanceTimingFeature = /* @__PURE__ */ defineFeature({
	id: 'performance-timing',
	category: 'Developer',
	name: 'Performance timing',
	description:
		'Logs how long the note list and linked references take to update, in the developer console. For testing large vaults.',
	defaultEnabled: false,
	create: (ctx) => new PerformanceTimingFeature(ctx),
});
