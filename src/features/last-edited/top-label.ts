import { App, MarkdownView, TFile } from 'obsidian';

const CLS = 'smidig-last-edited';

/**
 * Manages one label element per open markdown view, placed directly under the
 * inline title, or at the top of the note when there is no inline title.
 */
export class TopLabel {
	private readonly labels = new Map<MarkdownView, HTMLElement>();

	constructor(private readonly app: App) {}

	/** Creates, moves or updates the label in every open markdown view. */
	update(textFor: (file: TFile) => string): void {
		const open = new Set<MarkdownView>();

		for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
			const view = leaf.view;
			if (!(view instanceof MarkdownView)) continue;
			open.add(view);

			const parent = this.parentFor(view);
			if (!view.file || !parent || this.isSourceMode(view)) {
				this.remove(view);
				continue;
			}

			let el = this.labels.get(view);
			if (!el) {
				el = createDiv({ cls: CLS });
				this.labels.set(view, el);
			}
			this.place(el, parent);
			const text = textFor(view.file);
			if (el.textContent !== text) el.setText(text);
		}

		for (const view of [...this.labels.keys()]) {
			if (!open.has(view)) this.remove(view);
		}
	}

	/** Whether any open markdown view shows this file. */
	isOpen(file: TFile): boolean {
		return this.app.workspace
			.getLeavesOfType('markdown')
			.some((leaf) => leaf.view instanceof MarkdownView && leaf.view.file === file);
	}

	/** Removes every label. */
	clear(): void {
		for (const view of [...this.labels.keys()]) this.remove(view);
	}

	private remove(view: MarkdownView): void {
		this.labels.get(view)?.remove();
		this.labels.delete(view);
	}

	/**
	 * Source mode is the raw editor, as opposed to live preview. Both report
	 * mode "source"; the view state tells them apart.
	 */
	private isSourceMode(view: MarkdownView): boolean {
		return view.getMode() === 'source' && view.getState().source === true;
	}

	/** The sizer element of the view's current mode, which holds the title and content. */
	private parentFor(view: MarkdownView): HTMLElement | null {
		const selector =
			view.getMode() === 'source' ? '.cm-sizer' : '.markdown-preview-sizer';
		return view.contentEl.querySelector<HTMLElement>(selector);
	}

	private place(el: HTMLElement, parent: HTMLElement): void {
		const title = parent.querySelector<HTMLElement>(':scope > .inline-title');
		if (title) {
			if (title.nextElementSibling !== el) title.after(el);
		} else if (parent.firstElementChild !== el) {
			parent.prepend(el);
		}
	}
}
