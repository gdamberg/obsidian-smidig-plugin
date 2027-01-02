import { type Editor, Notice, Platform } from 'obsidian';
import { defineFeature, Feature } from '../../core/feature';
import { browserFor, browserOptions, DEFAULT_BROWSER } from './browsers';
import { markdownLink } from './link';
import { readFrontTab } from './tab';

interface BrowserLinkSettings {
	browser: string;
}

class BrowserLinkFeature extends Feature<BrowserLinkSettings> {
	onload() {
		// Written for macOS only. Everything else leaves the feature idle.
		if (!Platform.isMacOS) return;
		this.addCommand({
			id: 'insert-browser-link',
			name: 'Insert link to current browser tab',
			editorCallback: (editor) => void this.insert(editor),
		});
	}

	private async insert(editor: Editor): Promise<void> {
		const selected = editor.getSelection();
		// Link text must stay on one line.
		if (selected.includes('\n')) {
			new Notice('Select text on a single line, or select nothing.');
			return;
		}
		const browser = browserFor(this.settings.browser);
		const tab = await readFrontTab(browser);
		if (!tab.ok) {
			new Notice(this.problem(browser.label, tab.reason, tab.detail), 8000);
			return;
		}
		if (!tab.url.trim()) {
			new Notice(`The front tab in ${browser.label} has no address.`);
			return;
		}
		// A permission dialog can take a while. The link only goes in if you are still in the same note.
		if (this.app.workspace.activeEditor?.editor !== editor) {
			new Notice('The link was not added because you moved to another note.');
			return;
		}
		// The selection may have changed while waiting, so the text is read again.
		editor.replaceSelection(markdownLink(tab.title, tab.url, editor.getSelection().includes('\n') ? '' : editor.getSelection()));
	}

	private problem(browser: string, reason: string, detail?: string): string {
		switch (reason) {
			case 'not-installed':
				return `${browser} is not installed.`;
			case 'not-running':
				return `${browser} is not open.`;
			case 'no-window':
				return `${browser} has no open window.`;
			case 'access':
				return `Obsidian is not allowed to control ${browser}. Allow it in System Settings → Privacy & Security → Automation.`;
			default:
				return `Could not read the tab from ${browser}. ${detail ?? ''}`.trim();
		}
	}
}

export const browserLinkFeature = defineFeature<BrowserLinkSettings>({
	id: 'browser-link',
	category: 'Writing',
	name: 'Browser link',
	description: 'Insert a link to the tab you have open in your browser. macOS only.',
	defaultSettings: { browser: DEFAULT_BROWSER },
	settings: [
		{
			name: 'Browser',
			desc: 'The browser to take the link from when you run Insert link to current browser tab. Only the title and address of the front tab are read. With text selected, that text becomes the link text. The first time, macOS asks to let Obsidian control the browser. Firefox is not supported, because it cannot be scripted this way.',
			control: { type: 'dropdown', key: 'browser', options: browserOptions() },
		},
	],
	create: (ctx) => new BrowserLinkFeature(ctx),
});
