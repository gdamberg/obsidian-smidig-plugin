import { type Editor, type EditorPosition, type Menu, MenuItem, Notice } from 'obsidian';
import { defineFeature, Feature } from '../../core/feature';
import { type Embed, embedAt, parseSize, sizeOf, withSize } from './embed';

type Level = 'small' | 'medium' | 'large';

interface EmbedSizeSettings {
	imageSmall: string;
	imageMedium: string;
	imageLarge: string;
	pdfSmall: string;
	pdfMedium: string;
	pdfLarge: string;
}

const LEVELS: Level[] = ['small', 'medium', 'large'];
const LABEL: Record<Level, string> = { small: 'Small', medium: 'Medium', large: 'Large' };
const IMAGE_DEFAULTS: Record<Level, number> = { small: 200, medium: 400, large: 700 };
const PDF_DEFAULTS: Record<Level, number> = { small: 300, medium: 600, large: 900 };

/** The part of CodeMirror's view that is used. `editor.cm` is not typed. */
interface CodeMirrorView {
	dom: HTMLElement;
	posAtDOM(node: Node): number;
}

/** An embed in the note that a menu item or command would resize. */
interface Target {
	line: number;
	embed: Embed;
}

class EmbedSizeFeature extends Feature<EmbedSizeSettings> {
	/** The rendered embed from the last right-click, or null if it was elsewhere. */
	private clicked: HTMLElement | null = null;

	onload() {
		// Clicks in every window, popouts included. They are only used to tell
		// which rendered embed a menu was opened on.
		this.track(activeDocument);
		this.registerEvent(
			this.app.workspace.on('window-open', (_win, window) => this.track(window.document)),
		);
		this.app.workspace.onLayoutReady(() =>
			this.app.workspace.iterateAllLeaves((leaf) =>
				this.track(leaf.view.containerEl.ownerDocument),
			),
		);
		for (const level of LEVELS) {
			this.addCommand({
				id: `embed-size-${level}`,
				name: `Set embed size to ${level}`,
				editorCheckCallback: (checking, editor) => {
					const target = this.targetAtCursor(editor);
					if (!target) return false;
					if (!checking) this.resize(editor, level, target);
					return true;
				},
			});
		}
		// Text and PDF embeds get the editor menu. A rendered image gets its
		// own menu for the image file, built with file-menu.
		this.registerEvent(
			this.app.workspace.on('editor-menu', (menu: Menu, editor: Editor) =>
				this.addItems(menu, editor),
			),
		);
		this.registerEvent(
			this.app.workspace.on('file-menu', (menu: Menu) => {
				const editor = this.app.workspace.activeEditor?.editor;
				if (editor && this.clicked) this.addItems(menu, editor);
			}),
		);
	}

	private readonly menus = new WeakSet<Menu>();
	private readonly tracked = new Set<Document>();

	/**
	 * A rendered embed in Live Preview doesn't move the text cursor when it is
	 * right-clicked, and a PDF's "..." button is a left click. So note which
	 * embed was clicked. This runs before Obsidian builds the menu, and a
	 * click anywhere else clears it.
	 */
	private track(doc: Document): void {
		if (this.tracked.has(doc)) return;
		this.tracked.add(doc);
		for (const type of ['contextmenu', 'click'] as const) {
			this.registerDomEvent(
				doc,
				type,
				(evt) => {
					const target = evt.target as Element | null;
					this.clicked =
						target?.closest?.<HTMLElement>('.internal-embed, .image-embed') ?? null;
				},
				true,
			);
		}
	}

	private addItems(menu: Menu, editor: Editor): void {
		if (this.menus.has(menu)) return;
		const target = this.targetForMenu(editor);
		if (!target) return;
		this.menus.add(menu);
		const { kind } = target.embed;
		if (!kind) return;
		const current = sizeOf(target.embed);
		const add = (into: Menu, flat: boolean) => {
			for (const level of LEVELS) {
				into.addItem((item) => {
					item.setTitle(flat ? `Preview size: ${level}` : LABEL[level])
						.setChecked(current === this.sizeFor(kind, level))
						.onClick(() => this.resize(editor, level, target));
					if (flat) item.setSection('smidig-embed-size');
				});
			}
		};
		// setSubmenu is not in the typings, but other plugins use it. Without
		// it the three sizes go straight into the menu.
		const canNest =
			typeof (MenuItem.prototype as unknown as { setSubmenu?: unknown }).setSubmenu ===
			'function';
		if (!canNest) {
			add(menu, true);
			return;
		}
		menu.addItem((item) => {
			item.setTitle('Preview size').setIcon('move-diagonal').setSection('smidig-embed-size');
			const submenu = (item as unknown as { setSubmenu(): Menu }).setSubmenu();
			add(submenu, false);
		});
	}

	/** Where a rendered embed starts in the note, or null if it isn't in this editor. */
	private placeOf(editor: Editor, el: HTMLElement): EditorPosition | null {
		const cm = (editor as unknown as { cm?: CodeMirrorView }).cm;
		if (!cm?.dom.contains(el)) return null;
		try {
			return editor.offsetToPos(cm.posAtDOM(el));
		} catch {
			return null;
		}
	}

	private targetAt(editor: Editor, line: number, ch: number): Target | null {
		const embed = embedAt(editor.getLine(line), ch);
		return embed?.kind ? { line, embed } : null;
	}

	private targetAtCursor(editor: Editor): Target | null {
		const { line, ch } = editor.getCursor();
		return this.targetAt(editor, line, ch);
	}

	/**
	 * The embed that was clicked, else the one under the cursor. A click on an
	 * embed this editor can't place (another pane, a hover preview) gives
	 * nothing, so the cursor's embed is never resized by mistake.
	 */
	private targetForMenu(editor: Editor): Target | null {
		if (!this.clicked) return this.targetAtCursor(editor);
		const place = this.placeOf(editor, this.clicked);
		return place ? this.targetAt(editor, place.line, place.ch) : null;
	}

	private resize(editor: Editor, level: Level, target: Target): void {
		const { line, embed } = target;
		if (!embed.kind) return;
		// The menu may have been open while the note changed.
		if (editor.getLine(line).slice(embed.start, embed.end) !== embed.text) {
			new Notice('The note changed. Try again.');
			return;
		}
		const text = withSize(embed, this.sizeFor(embed.kind, level));
		if (text === null || text === embed.text) return;
		editor.replaceRange(text, { line, ch: embed.start }, { line, ch: embed.end });
	}

	/** Read at use time, so a changed setting applies to the next resize. */
	private sizeFor(kind: 'image' | 'pdf', level: Level): number {
		const s = this.settings;
		const [value, fallback] =
			kind === 'image'
				? [{ small: s.imageSmall, medium: s.imageMedium, large: s.imageLarge }[level], IMAGE_DEFAULTS[level]]
				: [{ small: s.pdfSmall, medium: s.pdfMedium, large: s.pdfLarge }[level], PDF_DEFAULTS[level]];
		return parseSize(value, fallback);
	}
}

export const embedSizeFeature = defineFeature<EmbedSizeSettings>({
	id: 'embed-size',
	category: 'Writing',
	name: 'Embed size',
	description:
		'Set an image or PDF embed to small, medium or large from the right-click menu or the command palette, like View as in Apple Notes.',
	defaultSettings: {
		imageSmall: String(IMAGE_DEFAULTS.small),
		imageMedium: String(IMAGE_DEFAULTS.medium),
		imageLarge: String(IMAGE_DEFAULTS.large),
		pdfSmall: String(PDF_DEFAULTS.small),
		pdfMedium: String(PDF_DEFAULTS.medium),
		pdfLarge: String(PDF_DEFAULTS.large),
	},
	settings: [
		{
			type: 'group',
			heading: 'Image width (pixels)',
			items: (['Small', 'Medium', 'Large'] as const).map((label) => ({
				name: label,
				desc: `Written as the width in the link, like ![[photo.png|${IMAGE_DEFAULTS[label.toLowerCase() as Level]}]]. A whole number from 20 to 10000, otherwise the default is used.`,
				control: {
					type: 'text' as const,
					key: `image${label}`,
					placeholder: String(IMAGE_DEFAULTS[label.toLowerCase() as Level]),
				},
			})),
		},
		{
			type: 'group',
			heading: 'PDF height (pixels)',
			items: (['Small', 'Medium', 'Large'] as const).map((label) => ({
				name: label,
				desc: `Written as the height in the link, like ![[doc.pdf#height=${PDF_DEFAULTS[label.toLowerCase() as Level]}]]. A whole number from 20 to 10000, otherwise the default is used.`,
				control: {
					type: 'text' as const,
					key: `pdf${label}`,
					placeholder: String(PDF_DEFAULTS[label.toLowerCase() as Level]),
				},
			})),
		},
	],
	create: (ctx) => new EmbedSizeFeature(ctx),
});
