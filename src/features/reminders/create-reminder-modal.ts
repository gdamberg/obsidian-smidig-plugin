import { type App, Modal, Setting } from 'obsidian';
import { type Due, dueFromInputs, parseDue } from './due';
import type { ReminderList } from '../../core/eventkit/reminder';

/** How the dialog starts. */
export interface DialogPrefs {
	dateInput: 'text' | 'picker';
	/** Id of the list to start with, or empty for the Reminders default list. */
	list: string;
}

export interface DialogValues {
	title: string;
	due: Due | null;
	listId: string;
}

export interface DialogHooks {
	/** The reminder lists, or null if they could not be read. */
	lists(): Promise<ReminderList[] | null>;
	/** Called when the due date box is switched between typing and the picker. */
	rememberDateInput(mode: 'text' | 'picker'): void;
	/** Creates the reminder. Returns an error message, or null when it worked. */
	submit(values: DialogValues): Promise<string | null>;
}

const CLS = 'smidig-reminder-modal';

/** A small dialog to check a reminder's title, due date and list before it is created. */
export class CreateReminderModal extends Modal {
	private title: string;
	private due: Due | null = null;
	private text = '';
	private day = '';
	private time = '';
	private listId: string;
	private dateInput: 'text' | 'picker';
	private lists: ReminderList[] = [];
	private busy = false;
	private closed = false;
	private errorEl!: HTMLElement;
	private createButton!: HTMLButtonElement;
	private dueSetting!: Setting;

	constructor(
		app: App,
		initialTitle: string,
		prefs: DialogPrefs,
		private readonly hooks: DialogHooks,
	) {
		super(app);
		this.title = initialTitle;
		this.listId = prefs.list;
		this.dateInput = prefs.dateInput;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.addClass(CLS);
		this.setTitle('Create reminder');

		new Setting(contentEl).setName('Title').addText((input) => {
			input.setValue(this.title).onChange((value) => {
				this.title = value;
				this.refreshButton();
			});
			input.inputEl.addClass(`${CLS}-wide`);
			input.inputEl.addEventListener('keydown', (evt) => {
				// Enter that confirms an IME composition must not create the reminder.
				if (evt.key === 'Enter' && !evt.isComposing) void this.create();
			});
			window.setTimeout(() => input.inputEl.select(), 0);
		});

		this.dueSetting = new Setting(contentEl);
		this.renderDue();

		const listSetting = new Setting(contentEl).setName('List');
		listSetting.addDropdown((dropdown) => {
			dropdown.addOption(this.listId, 'Loading…').setValue(this.listId).setDisabled(true);
			void this.hooks.lists().then((lists) => {
				if (this.closed) return;
				if (!lists) listSetting.setDesc('Could not read your lists. The reminder goes to the default list.');
				dropdown.selectEl.empty();
				dropdown.setDisabled(false);
				dropdown.addOption('', 'Reminders default list');
				this.lists = lists ?? [];
				for (const list of this.lists) dropdown.addOption(list.id, list.title);
				// A list that was deleted since last time falls back to the default.
				this.listId = this.lists.some((l) => l.id === this.listId) ? this.listId : '';
				dropdown.setValue(this.listId);
			});
			dropdown.onChange((value) => (this.listId = value));
		});

		contentEl.createDiv({
			cls: `${CLS}-hint`,
			text: 'The reminder links back to this note. The link holds your vault name and the note path.',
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

	/** The due row: a text box that understands "tomorrow 3pm", or a date picker. */
	private renderDue(): void {
		const setting = this.dueSetting;
		setting.clear();
		setting.setName('Due').setDesc('');
		const preview = setting.descEl;

		const showPreview = () => {
			if (this.dateInput === 'text') {
				this.due = parseDue(this.text);
				preview.setText(
					!this.text.trim()
						? 'No due date. Try "tomorrow", "friday 3pm" or "15 march".'
						: this.due
							? describe(this.due)
							: 'Could not read that as a date.',
				);
				preview.toggleClass(`${CLS}-bad`, !!this.text.trim() && !this.due);
			} else {
				this.due = dueFromInputs(this.day, this.time);
				preview.setText(this.due ? describe(this.due) : 'No due date. Pick a day, and a time if you like.');
				preview.removeClass(`${CLS}-bad`);
			}
			this.refreshButton();
		};

		if (this.dateInput === 'text') {
			setting.addText((input) => {
				input.setPlaceholder('tomorrow 3pm').setValue(this.text).onChange((value) => {
					this.text = value;
					showPreview();
				});
				input.inputEl.addEventListener('keydown', (evt) => {
					if (evt.key === 'Enter' && !evt.isComposing) void this.create();
				});
			});
		} else {
			setting.addText((input) => {
				input.inputEl.type = 'date';
				input.setValue(this.day).onChange((value) => {
					this.day = value;
					showPreview();
				});
			});
			setting.addText((input) => {
				input.inputEl.type = 'time';
				input.setValue(this.time).onChange((value) => {
					this.time = value;
					showPreview();
				});
			});
		}
		setting.addExtraButton((button) =>
			button
				.setIcon(this.dateInput === 'text' ? 'calendar' : 'text-cursor-input')
				.setTooltip(this.dateInput === 'text' ? 'Use a date picker' : 'Type the date')
				.onClick(() => {
					this.dateInput = this.dateInput === 'text' ? 'picker' : 'text';
					this.hooks.rememberDateInput(this.dateInput);
					this.renderDue();
				}),
		);
		showPreview();
	}

	/** Create needs a title, and a date that can be read if one was typed. */
	private canCreate(): boolean {
		if (this.busy || !this.title.trim()) return false;
		if (this.dateInput === 'text') return !this.text.trim() || this.due !== null;
		return (!this.day && !this.time) || this.due !== null;
	}

	private refreshButton(): void {
		if (this.createButton) this.createButton.disabled = !this.canCreate();
	}

	private async create(): Promise<void> {
		if (!this.canCreate()) return;
		this.busy = true;
		this.refreshButton();
		this.errorEl.empty();
		const error = await this.hooks.submit({
			title: this.title.trim(),
			due: this.due,
			listId: this.listId,
		});
		if (error === null) {
			this.close();
			return;
		}
		this.busy = false;
		this.errorEl.setText(error);
		this.refreshButton();
	}
}

/** "Tomorrow, 15:00" style text for the preview under the date box. */
function describe(due: Due): string {
	const day = due.date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
	if (!due.hasTime) return day;
	return `${day}, ${due.date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
}
