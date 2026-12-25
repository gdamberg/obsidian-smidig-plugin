import { defineFeature, Feature } from '../../core/feature';

class IntervalLogFeature extends Feature {
	onload() {
		this.registerInterval(
			window.setInterval(() => console.debug('Smidig interval'), 5 * 60 * 1000),
		);
	}
}

export const intervalLogFeature = defineFeature({
	id: 'interval-log',
	name: 'Interval log',
	description: 'Logs to the console every five minutes. Only useful for testing.',
	create: (ctx) => new IntervalLogFeature(ctx),
});
