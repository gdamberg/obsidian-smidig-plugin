import { App, MarkdownView, Notice, setIcon, setTooltip, TFile } from 'obsidian';
import { defineFeature, Feature } from '../../core/feature';

const HIDE_CLS = 'smidig-properties-hidden';
const SHOW_CLS = 'smidig-properties-shown';

/** Obsidian's **Settings → Editor → Properties in document**. */
/** Not in the public API, so reach it defensively. */
function readSetting(app: App): unknown {
	const vault = app.vault as unknown as { getConfig?(key: string): unknown };
	return vault.getConfig?.('propertiesInDocument');
}

function propertiesSetting(view: MarkdownView): unknown {
	return readSetting(view.app);
}

/** Whether this Obsidian still has the setting we depend on. */
function isSupported(app: App): boolean {
	const value = readSetting(app);
	return value === 'visible' || value === 'hidden' || value === 'source';
}

function propertiesVisibleByDefault(view: MarkdownView): boolean {
	return propertiesSetting(view) !== 'hidden';
}

/** State of one open view. Never saved: it ends when the note is closed. */
interface ViewState {
	file: TFile | null;
	/** True when the user flipped the vault default for this note. */
	flipped: boolean;
	button: HTMLElement;
	/** The tooltip currently set on the button. */
	label?: string;
}

class TogglePropertiesFeature extends Feature {
	private readonly views = new Map<MarkdownView, ViewState>();

	onload() {
		if (!isSupported(this.app)) {
			new Notice(
				'Toggle properties is off because this version of Obsidian is not supported.',
			);
			return;
		}
		this.register(() => this.removeAll());

		const refresh = () => this.refresh();
		this.registerEvent(this.app.workspace.on('file-open', refresh));
		this.registerEvent(this.app.workspace.on('active-leaf-change', refresh));
		this.registerEvent(this.app.workspace.on('layout-change', refresh));
		this.app.workspace.onLayoutReady(refresh);

		this.addCommand({
			id: 'toggle-properties',
			name: 'Show or hide properties in the current note',
			checkCallback: (checking) => {
				const view = this.app.workspace.getActiveViewOfType(MarkdownView);
				if (!view?.file || this.isDisabled(view)) return false;
				if (!checking) this.toggle(view);
				return true;
			},
		});
	}

	private toggle(view: MarkdownView): void {
		const state = this.stateFor(view);
		if (!state) return;
		state.flipped = !state.flipped;
		this.apply(view, state);
	}

	/** Adds the button to new views, resets views that opened another note, drops closed ones. */
	private refresh(): void {
		const open = new Set<MarkdownView>();
		for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
			if (leaf.view instanceof MarkdownView) {
				open.add(leaf.view);
				this.stateFor(leaf.view);
			}
		}
		for (const view of [...this.views.keys()]) {
			if (!open.has(view)) this.forget(view);
		}
		for (const [view, state] of this.views) this.apply(view, state);
	}

	private stateFor(view: MarkdownView): ViewState | undefined {
		let state = this.views.get(view);
		if (state && state.file !== view.file) {
			// A different note in the same tab starts from the vault default.
			state.file = view.file;
			state.flipped = false;
		}
		if (!state) {
			const button = view.addAction(
				'eye-off',
				'Hide properties',
				() => this.toggle(view),
			);
			state = { file: view.file, flipped: false, button };
			this.views.set(view, state);
		}
		return state;
	}

	private apply(view: MarkdownView, state: ViewState): void {
		const disabled = this.isDisabled(view);
		state.button.toggle(!disabled);

		const { contentEl } = view;
		contentEl.removeClasses([HIDE_CLS, SHOW_CLS]);
		if (disabled) return;

		const byDefault = propertiesVisibleByDefault(view);
		const showing = byDefault !== state.flipped;
		// Only add a class when the note differs from the vault default.
		if (state.flipped) contentEl.addClass(byDefault ? HIDE_CLS : SHOW_CLS);

		// The icon says what a click will do.
		const label = showing ? 'Hide properties' : 'Show properties';
		if (state.label !== label) {
			state.label = label;
			setIcon(state.button, showing ? 'eye-off' : 'eye');
			setTooltip(state.button, label);
			state.button.setAttribute('aria-label', label);
		}
	}

	/**
	 * The feature does nothing in source mode, or when the vault shows
	 * properties as source (YAML text), which can't be toggled with CSS.
	 */
	private isDisabled(view: MarkdownView): boolean {
		return this.isSourceMode(view) || propertiesSetting(view) === 'source';
	}

	/**
	 * Source mode is the raw editor, as opposed to live preview. Both report
	 * mode "source"; the view state tells them apart.
	 */
	private isSourceMode(view: MarkdownView): boolean {
		return view.getMode() === 'source' && view.getState().source === true;
	}

	private forget(view: MarkdownView): void {
		this.views.get(view)?.button.remove();
		view.contentEl.removeClasses([HIDE_CLS, SHOW_CLS]);
		this.views.delete(view);
	}

	private removeAll(): void {
		for (const view of [...this.views.keys()]) this.forget(view);
	}
}

export const togglePropertiesFeature = defineFeature({
	id: 'toggle-properties',
	category: 'Note details',
	name: 'Toggle properties',
	description: 'Add a button to show or hide properties in the current note. You can also give it a hotkey.',
	create: (ctx) => new TogglePropertiesFeature(ctx),
});
