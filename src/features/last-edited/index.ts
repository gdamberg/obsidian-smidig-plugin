import { debounce, moment, TFile } from 'obsidian';
import { defineFeature, Feature } from '../../core/feature';
import { TopLabel } from './top-label';

type Placement = 'top' | 'status-bar' | 'both';

type TimeFormat = 'system' | 'iso' | 'relative';

interface LastEditedSettings {
	placement: Placement;
	format: TimeFormat;
}

function formatTime(file: TFile, format: TimeFormat): string {
	switch (format) {
		case 'iso':
			return moment(file.stat.mtime).format('YYYY-MM-DD HH:mm');
		case 'relative':
			return moment(file.stat.mtime).fromNow();
		default:
			return new Date(file.stat.mtime).toLocaleString(undefined, {
				dateStyle: 'medium',
				timeStyle: 'short',
			});
	}
}

class LastEditedFeature extends Feature<LastEditedSettings> {
	private readonly top = new TopLabel(this.app);
	private statusEl?: HTMLElement;

	onload() {
		this.register(() => this.top.clear());

		// A view's DOM is often not built yet when these events fire, so also
		// refresh once more shortly after the last event.
		const later = debounce(() => this.refresh(), 150, true);
		this.register(() => later.cancel());
		const refresh = () => {
			this.refresh();
			later();
		};
		this.registerEvent(this.app.workspace.on('file-open', refresh));
		this.registerEvent(this.app.workspace.on('active-leaf-change', refresh));
		this.registerEvent(this.app.workspace.on('layout-change', refresh));
		// Fires after a save, when the file's modified time has changed. Other
		// files are not on screen, so their saves don't matter.
		this.registerEvent(
			this.app.vault.on('modify', (file) => {
				if (file instanceof TFile && this.top.isOpen(file)) refresh();
			}),
		);

		this.app.workspace.onLayoutReady(() => {
			refresh();
			this.keepBeforeSync();
		});

		// "2 hours ago" goes stale without any file event.
		this.registerInterval(
			window.setInterval(() => {
				if (this.settings.format === 'relative') this.refresh();
			}, 60 * 1000),
		);
	}

	/**
	 * Sync's status bar item may be added after ours, so watch the status bar
	 * and move our item back in front when it shows up.
	 */
	private keepBeforeSync(): void {
		const bar = activeDocument.querySelector('.status-bar');
		if (!bar) return;
		const observer = new MutationObserver(() => {
			if (this.statusEl) this.placeBeforeSync(this.statusEl);
		});
		observer.observe(bar, { childList: true });
		this.register(() => observer.disconnect());
	}

	onSettingsChange() {
		this.refresh();
	}

	private refresh(): void {
		this.refreshStatusBar();
		if (this.settings.placement !== 'status-bar') this.top.update((file) => formatTime(file, this.settings.format));
		else this.top.clear();
	}

	private refreshStatusBar(): void {
		const file = this.app.workspace.getActiveFile();
		const show = this.settings.placement !== 'top' && file;

		// Create the item once and hide it, instead of removing and recreating it:
		// every addStatusBarItem call registers another cleanup.
		this.statusEl ??= this.addStatusBarItem();
		if (!show) {
			this.statusEl.hide();
			return;
		}
		this.statusEl.show();
		const text = formatTime(file, this.settings.format);
		if (this.statusEl.textContent !== text) this.statusEl.setText(text);
		this.placeBeforeSync(this.statusEl);
	}

	/** Puts the item just before Sync's status bar item, if Sync is on. */
	private placeBeforeSync(el: HTMLElement): void {
		const sync = activeDocument.querySelector('.status-bar > .plugin-sync');
		if (sync && el.nextElementSibling !== sync) sync.before(el);
	}
}

export const lastEditedFeature = defineFeature<LastEditedSettings>({
	id: 'last-edited',
	category: 'Note details',
	name: 'Last edited',
	description: 'Show when the open note was last edited.',
	defaultSettings: { placement: 'status-bar', format: 'relative' },
	settings: [
		{
			name: 'Show in',
			desc: 'Where to show the time. Top of note puts it under the note title, or at the top when the inline title is off. The status bar is not available on mobile.',
			control: {
				type: 'dropdown',
				key: 'placement',
				options: {
					top: 'Top of note',
					'status-bar': 'Status bar',
					both: 'Top of note and status bar',
				},
			},
		},
		{
			name: 'Time format',
			desc: 'How the time is written. System default follows your computer\'s language and region.',
			control: {
				type: 'dropdown',
				key: 'format',
				options: {
					system: 'System default',
					iso: 'ISO (2026-12-26 14:03)',
					relative: 'Relative (2 hours ago)',
				},
			},
		},
	],
	create: (ctx) => new LastEditedFeature(ctx),
});
