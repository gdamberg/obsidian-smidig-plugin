import { type App, MarkdownView, Menu, setTooltip, type TFile } from 'obsidian';
import { reminderLinks } from './reminder-property';

/** A Lucide icon name. A checklist says "to do" and can't be mistaken for a notification. */
export const REMINDER_ICON = 'list-todo';

/**
 * An icon in the header of a note that has reminders linked in its properties.
 * One reminder opens in the Reminders app at once, several show a menu. The
 * icon is added next to the other note header icons, such as the one that
 * shows or hides properties.
 */
export class ReminderButtons {
	private readonly buttons = new Map<MarkdownView, { button: HTMLElement; links: string[] }>();

	constructor(
		private readonly app: App,
		/** The property that holds the links. Read each time, so a change applies at once. */
		private readonly property: () => string,
	) {}

	/** Adds, updates or removes the icon in every open note. */
	refresh(): void {
		const open = new Set<MarkdownView>();
		for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
			if (!(leaf.view instanceof MarkdownView)) continue;
			open.add(leaf.view);
			this.update(leaf.view);
		}
		for (const view of [...this.buttons.keys()]) {
			if (!open.has(view)) this.forget(view);
		}
	}

	removeAll(): void {
		for (const view of [...this.buttons.keys()]) this.forget(view);
	}

	private linksOf(file: TFile | null): string[] {
		if (!file) return [];
		const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
		return reminderLinks(frontmatter?.[this.property()]);
	}

	private update(view: MarkdownView): void {
		const links = this.linksOf(view.file);
		const shown = this.buttons.get(view);
		if (links.length === 0) {
			if (shown) this.forget(view);
			return;
		}
		if (shown) {
			shown.links = links;
			this.label(shown.button, links.length);
			return;
		}
		const entry = { button: view.addAction(REMINDER_ICON, 'Open reminder', () => this.open(view)), links };
		this.label(entry.button, links.length);
		this.buttons.set(view, entry);
	}

	private label(button: HTMLElement, count: number): void {
		const text = count === 1 ? 'Open reminder' : `Open a reminder (${count})`;
		setTooltip(button, text);
		button.setAttribute('aria-label', text);
	}

	private open(view: MarkdownView): void {
		const entry = this.buttons.get(view);
		if (!entry) return;
		const [only] = entry.links;
		if (entry.links.length === 1 && only) {
			activeWindow.open(only);
			return;
		}
		const menu = new Menu();
		entry.links.forEach((link, index) =>
			menu.addItem((item) =>
				item.setTitle(`Open reminder ${index + 1}`).setIcon(REMINDER_ICON).onClick(() => activeWindow.open(link)),
			),
		);
		const rect = entry.button.getBoundingClientRect();
		menu.showAtPosition({ x: rect.left, y: rect.bottom });
	}

	private forget(view: MarkdownView): void {
		this.buttons.get(view)?.button.remove();
		this.buttons.delete(view);
	}
}
