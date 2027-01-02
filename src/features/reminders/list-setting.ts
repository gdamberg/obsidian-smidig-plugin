import { Platform } from 'obsidian';
import {
	readReminderLists,
	readRemindersStatus,
	requestRemindersAccess,
} from '../../core/eventkit/eventkit';
import type { FeatureSettingsApi } from '../../core/feature';

const CLS = 'smidig-reminders-choice';

/**
 * A dropdown for the list new reminders start in. Opening the page never asks
 * macOS for access: until it is allowed, there is a button for that.
 */
export function renderDefaultList(el: HTMLElement, api: FeatureSettingsApi): void {
	const select = el.createEl('select', { cls: 'dropdown' });
	select.createEl('option', { value: '', text: 'Reminders default list' });
	select.disabled = true;
	select.addEventListener('change', () => void api.set('list', select.value));
	if (!Platform.isMacOS) return;

	const note = el.createDiv({ cls: CLS });
	const saved = api.get('list') as string;

	const load = async (): Promise<void> => {
		note.empty();
		const status = await readRemindersStatus();
		if (status === 'not-asked') {
			const button = note.createEl('button', { text: 'Allow access to reminders' });
			button.addEventListener('click', () => {
				button.disabled = true;
				void requestRemindersAccess().then(load);
			});
			return;
		}
		if (status !== 'allowed') {
			note.setText(
				status === 'denied'
					? 'Obsidian is not allowed to read your reminders. Allow it in System Settings → Privacy & Security → Reminders.'
					: 'Could not check access to your reminders.',
			);
			return;
		}
		const result = await readReminderLists();
		if (!result.ok) {
			note.setText('Could not read your reminder lists.');
			return;
		}
		select.empty();
		select.createEl('option', { value: '', text: 'Reminders default list' });
		for (const list of result.calendars) {
			select.createEl('option', { value: list.id, text: list.title });
		}
		const found = result.calendars.some((l) => l.id === saved);
		select.value = found ? saved : '';
		select.disabled = false;
		// The list was deleted, so stop keeping its id and use the default.
		if (saved && !found) void api.set('list', '');
	};
	void load();
}
