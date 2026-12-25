import { Notice } from 'obsidian';
import { defineFeature, Feature } from '../../core/feature';

class RibbonIconFeature extends Feature {
	onload() {
		this.addRibbonIcon('dice', 'Smidig sample', () => {
			new Notice('This is a notice!');
		});
	}
}

export const ribbonIconFeature = defineFeature({
	id: 'ribbon-icon',
	name: 'Ribbon icon',
	description: 'Adds a ribbon icon that shows a notice.',
	defaultEnabled: true,
	create: (ctx) => new RibbonIconFeature(ctx),
});
