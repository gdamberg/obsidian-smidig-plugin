import { Platform } from 'obsidian';
import type { FeatureSettingsApi } from '../../core/feature';
import { accessMessage, readFolders } from './notes';

const CLS = 'smidig-apple-notes-choice';

/**
 * A dropdown for the folder new notes go to. Reading the folders asks macOS
 * to let Obsidian control Notes, so it only happens when the button is used.
 */
export function renderDefaultFolder(el: HTMLElement, api: FeatureSettingsApi): void {
	const select = el.createEl('select', { cls: 'dropdown' });
	select.createEl('option', { value: '', text: 'Notes default folder' });
	const saved = api.get('folder') as string;
	if (saved) select.createEl('option', { value: saved, text: (api.get('folderName') as string) || saved });
	select.value = saved;
	select.addEventListener('change', () => {
		void api.set('folder', select.value);
		void api.set('folderName', select.selectedOptions[0]?.text ?? '');
	});
	if (!Platform.isMacOS) {
		select.disabled = true;
		return;
	}

	const note = el.createDiv({ cls: CLS });
	const button = note.createEl('button', { text: 'Load folders' });
	button.addEventListener('click', () => {
		button.disabled = true;
		void readFolders().then((result) => {
			if (!result.ok) {
				button.disabled = false;
				note.createDiv({
					text: result.reason === 'access' ? accessMessage() : `Could not read your folders. ${result.detail ?? ''}`,
				});
				return;
			}
			select.empty();
			select.createEl('option', { value: '', text: 'Notes default folder' });
			for (const folder of result.folders) {
				select.createEl('option', {
					value: folder.id,
					text: folder.account ? `${folder.account} / ${folder.name}` : folder.name,
				});
			}
			// A folder that is gone is kept as missing, because the read may be incomplete.
			if (saved && !result.folders.some((f) => f.id === saved)) {
				select.createEl('option', { value: saved, text: 'Folder not found (using the default)' });
			}
			select.value = saved;
			note.remove();
		});
	});
}
