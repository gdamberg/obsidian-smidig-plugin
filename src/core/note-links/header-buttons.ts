import { type App, MarkdownView, Menu, setTooltip, type TFile } from 'obsidian';
import { linksIn } from './property';

export interface HeaderButtonOptions {
	/** The property that holds the links. Read each time, so a change applies at once. */
	property(): string;
	/** Only values that start with this count as links. */
	prefix: string;
	/** A Lucide icon name. */
	icon: string;
	/** The tooltip when the note has this many links. */
	label(count: number): string;
	/** The text of entry `index` (from 1) when there are several links. */
	itemLabel(index: number): string;
	open(link: string): void;
}

/**
 * An icon in the header of a note whose property holds links. One link is
 * opened at once, several show a menu. The icon is added next to the other
 * note header icons, such as the one that shows or hides properties.
 */
export class NoteLinkButtons {
	private readonly buttons = new Map<MarkdownView, { button: HTMLElement; links: string[] }>();

	constructor(
		private readonly app: App,
		private readonly options: HeaderButtonOptions,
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
		return linksIn(frontmatter?.[this.options.property()], this.options.prefix);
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
		const button = view.addAction(this.options.icon, this.options.label(links.length), () => this.open(view));
		this.label(button, links.length);
		this.buttons.set(view, { button, links });
	}

	private label(button: HTMLElement, count: number): void {
		const text = this.options.label(count);
		setTooltip(button, text);
		button.setAttribute('aria-label', text);
	}

	private open(view: MarkdownView): void {
		const entry = this.buttons.get(view);
		if (!entry) return;
		const [only] = entry.links;
		if (entry.links.length === 1 && only) {
			this.options.open(only);
			return;
		}
		const menu = new Menu();
		entry.links.forEach((link, index) =>
			menu.addItem((item) =>
				item
					.setTitle(this.options.itemLabel(index + 1))
					.setIcon(this.options.icon)
					.onClick(() => this.options.open(link)),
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
