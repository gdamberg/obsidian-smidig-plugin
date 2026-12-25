import { MarkdownView } from 'obsidian';
import { defineFeature, Feature } from '../../core/feature';
import { DemoModal } from './modal';

class SampleCommandsFeature extends Feature {
	onload() {
		this.addCommand({
			id: 'open-modal-simple',
			name: 'Open modal (simple)',
			callback: () => new DemoModal(this.app).open(),
		});

		this.addCommand({
			id: 'replace-selected',
			name: 'Replace selected content',
			editorCallback: (editor) => {
				editor.replaceSelection('Sample editor command');
			},
		});

		this.addCommand({
			id: 'open-modal-complex',
			name: 'Open modal (complex)',
			checkCallback: (checking) => {
				const view = this.app.workspace.getActiveViewOfType(MarkdownView);
				if (!view) return false;
				if (!checking) new DemoModal(this.app).open();
				return true;
			},
		});
	}
}

export const sampleCommandsFeature = defineFeature({
	id: 'sample-commands',
	name: 'Sample commands',
	description: 'Adds commands that open a modal or replace the selection.',
	defaultEnabled: true,
	create: (ctx) => new SampleCommandsFeature(ctx),
});
