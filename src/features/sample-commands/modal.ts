import { Modal } from 'obsidian';

/** A modal that shows a short message. */
export class DemoModal extends Modal {
	onOpen() {
		this.contentEl.setText('Woah!');
	}

	onClose() {
		this.contentEl.empty();
	}
}
