import { type App, Modal, Setting } from 'obsidian';
import type { NoteFolder } from './notes';

export interface NoteDialogValues {
	title: string;
	/** A folder id, or empty for the default folder. */
	folderId: string;
}

export interface NoteDialogHooks {
	/** The folders, or null if they could not be read. */
	folders(): Promise<NoteFolder[] | null>;
	/** Creates the note. Returns an error message, or null when it worked. */
	submit(values: NoteDialogValues): Promise<string | null>;
}

const CLS = 'smidig-note-modal';

/** A small dialog to check a note's title and folder before it is created in Notes. */
export class CreateNoteModal extends Modal {
	private title: string;
	private busy = false;
	private closed = false;
	private errorEl!: HTMLElement;
	private createButton!: HTMLButtonElement;

	constructor(
		app: App,
		initialTitle: string,
		private folderId: string,
		private readonly hooks: NoteDialogHooks,
	) {
		super(app);
		this.title = initialTitle;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.addClass(CLS);
		this.setTitle('Create Apple Note');

		new Setting(contentEl).setName('Title').addText((input) => {
			input.setValue(this.title).onChange((value) => {
				this.title = value;
				this.refreshButton();
			});
			input.inputEl.addClass(`${CLS}-wide`);
			input.inputEl.addEventListener('keydown', (evt) => {
				// Enter that confirms an IME composition must not create the note.
				if (evt.key === 'Enter' && !evt.isComposing) void this.create();
			});
			window.setTimeout(() => input.inputEl.select(), 0);
		});

		const folderSetting = new Setting(contentEl).setName('Folder');
		folderSetting.addDropdown((dropdown) => {
			dropdown.addOption(this.folderId, 'Loading…').setValue(this.folderId).setDisabled(true);
			void this.hooks.folders().then((folders) => {
				if (this.closed) return;
				if (!folders) folderSetting.setDesc('Could not read your folders. The note goes to the default folder.');
				dropdown.selectEl.empty();
				dropdown.setDisabled(false);
				dropdown.addOption('', 'Notes default folder');
				for (const folder of folders ?? []) {
					dropdown.addOption(folder.id, folder.account ? `${folder.account} / ${folder.name}` : folder.name);
				}
				// A folder that was deleted since it was saved falls back to the default.
				this.folderId = (folders ?? []).some((f) => f.id === this.folderId) ? this.folderId : '';
				dropdown.setValue(this.folderId);
			});
			dropdown.onChange((value) => (this.folderId = value));
		});

		contentEl.createDiv({
			cls: `${CLS}-hint`,
			text: 'The text goes into Apple Notes, which may sync it to iCloud. Notes comes to the front when the note is made.',
		});
		this.errorEl = contentEl.createDiv({ cls: `${CLS}-error` });
		new Setting(contentEl).addButton((button) => {
			button.setButtonText('Create').setCta().onClick(() => void this.create());
			this.createButton = button.buttonEl;
		});
		this.refreshButton();
	}

	onClose(): void {
		this.closed = true;
		this.contentEl.empty();
	}

	private refreshButton(): void {
		if (this.createButton) this.createButton.disabled = this.busy || !this.title.trim();
	}

	private async create(): Promise<void> {
		if (this.busy || !this.title.trim()) return;
		this.busy = true;
		this.refreshButton();
		this.errorEl.empty();
		const error = await this.hooks.submit({ title: this.title.trim(), folderId: this.folderId });
		if (error === null) {
			this.close();
			return;
		}
		this.busy = false;
		this.errorEl.setText(error);
		this.refreshButton();
	}
}
