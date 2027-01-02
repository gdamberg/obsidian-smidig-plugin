import type { Category } from './categories';
import {
	App,
	Command,
	Component,
	EditorSuggest,
	ItemView,
	Setting,
	SettingDefinition,
	SettingDefinitionRender,
	SettingGroup,
	WorkspaceLeaf,
} from 'obsidian';
import type SmidigPlugin from '../main';

/** Reads and writes one feature's settings, for rows that draw themselves. */
export interface FeatureSettingsApi {
	app: App;
	get(key: string): unknown;
	set(key: string, value: unknown): Promise<void>;
}

/** A setting row that draws itself, and gets access to the feature's settings. */
export interface FeatureRenderSetting
	extends Omit<SettingDefinitionRender, 'render'> {
	render(
		setting: Setting,
		group: SettingGroup,
		api: FeatureSettingsApi,
	): void | (() => void);
}

/** A group of rows with a heading, on the feature's page or a subpage of it. */
export interface FeatureSettingsGroup<K extends string = string> {
	type: 'group';
	heading?: string;
	items: (SettingDefinition<K> | FeatureRenderSetting | FeatureSettingsPage<K>)[];
}

/** A subpage of the feature's page, for settings that belong together. */
export interface FeatureSettingsPage<K extends string = string> {
	type: 'page';
	name: string;
	desc?: string;
	items: FeatureSettingItem<K>[];
}

/** One entry in a feature's `settings`: a row, or a group or subpage of rows. */
export type FeatureSettingItem<K extends string = string> =
	| SettingDefinition<K>
	| FeatureRenderSetting
	| FeatureSettingsGroup<K>
	| FeatureSettingsPage<K>;

/** What a feature receives when it is switched on. */
export interface FeatureContext<S extends object = Record<string, never>> {
	plugin: SmidigPlugin;
	app: App;
	/** This feature's live settings object. Read it at use time, not once. */
	settings: S;
	saveSettings(): Promise<void>;
}

/**
 * Static description of a feature. The manager reads this without creating
 * the feature, and calls `create` each time the feature is switched on.
 */
export interface FeatureDefinition {
	/** Stable. Used as the settings key, so never rename after release. */
	id: string;
	name: string;
	description: string;
	/** The group it is listed under on the main settings page. */
	category?: Category;
	/** Whether the feature starts switched on for new users. Default: true. */
	defaultEnabled?: boolean;
	/**
	 * The text that starts this feature's suggestions, if it has one. The
	 * manager warns when two switched-on features use the same text.
	 */
	trigger?(settings: never): string;
	/** Omit for toggle-only features. */
	defaultSettings?: object;
	/**
	 * Setting rows for this feature, shown while it is on. Control keys are
	 * the names in `defaultSettings`; the settings tab scopes them to the
	 * feature. Declared here, not on the instance, so Obsidian's settings
	 * search can index them even while the feature is off.
	 */
	settings?: FeatureSettingItem[];
	create(ctx: FeatureContext<never>): Feature;
}

/** Typed helper for declaring a feature. Keeps `S` checked in `create`. */
export function defineFeature<S extends object = Record<string, never>>(def: {
	id: string;
	name: string;
	description: string;
	category?: Category;
	defaultEnabled?: boolean;
	trigger?(settings: S): string;
	defaultSettings?: S;
	settings?: FeatureSettingItem<Extract<keyof S, string>>[];
	create(ctx: FeatureContext<S>): Feature<S>;
}): FeatureDefinition {
	return def as unknown as FeatureDefinition;
}

type ViewCreator = (leaf: WorkspaceLeaf) => ItemView;

/**
 * Obsidian can't unregister a view type, and registering one twice throws.
 * So each type is registered once per plugin, and this table holds the
 * creator of whichever feature instance is currently on (null while off).
 */
const viewCreators = new WeakMap<object, Map<string, ViewCreator | null>>();

/**
 * Obsidian can't unregister an editor suggest either. One delegate per key is
 * registered for the plugin's lifetime and forwards to the current instance;
 * while the feature is off it has none and never triggers.
 */
const suggestDelegates = new WeakMap<object, Map<string, SuggestDelegate>>();

/** Forwards to whichever suggest currently fills its slot. */
class SuggestDelegate extends EditorSuggest<unknown> {
	/** The live suggest, or null while its feature is off. */
	current: EditorSuggest<unknown> | null = null;

	/** The live suggest, given the context Obsidian set on this delegate. */
	private get target(): EditorSuggest<unknown> | null {
		if (this.current) this.current.context = this.context;
		return this.current;
	}

	onTrigger(...args: Parameters<EditorSuggest<unknown>['onTrigger']>) {
		return this.current?.onTrigger(...args) ?? null;
	}

	getSuggestions(
		context: Parameters<EditorSuggest<unknown>['getSuggestions']>[0],
	) {
		return this.target?.getSuggestions(context) ?? [];
	}

	renderSuggestion(item: unknown, el: HTMLElement): void {
		this.target?.renderSuggestion(item, el);
	}

	selectSuggestion(item: unknown, evt: MouseEvent | KeyboardEvent): void {
		this.target?.selectSuggestion(item, evt);
		this.close();
	}
}

/** Stands in for a view whose feature was switched off. */
class InertView extends ItemView {
	constructor(
		leaf: WorkspaceLeaf,
		private readonly type: string,
	) {
		super(leaf);
	}

	getViewType(): string {
		return this.type;
	}

	getDisplayText(): string {
		return '';
	}
}

/**
 * Base class for features. Switching a feature on loads it as a child of
 * the plugin and switching it off unloads it, so everything registered
 * through the feature's own helpers (`registerEvent`, `registerDomEvent`,
 * `registerInterval`, `register`, and the helpers below) is cleaned up.
 *
 * Never use the plugin's `register*` helpers from a feature: they last
 * until the whole plugin unloads.
 */
export abstract class Feature<
	S extends object = Record<string, never>,
> extends Component {
	private active = true;

	constructor(protected readonly ctx: FeatureContext<S>) {
		super();
		this.register(() => {
			this.active = false;
		});
	}

	protected get app(): App {
		return this.ctx.app;
	}

	protected get settings(): S {
		return this.ctx.settings;
	}

	/** Called after one of this feature's settings was changed in the settings tab. */
	onSettingsChange?(): void;

	/**
	 * Adds a command that only runs while the feature is on. Obsidian can't
	 * remove commands, so a switched-off feature's command is hidden instead.
	 */
	protected addCommand(command: Command): void {
		const { callback, checkCallback, editorCallback, editorCheckCallback } =
			command;
		const wrapped: Command = { ...command };
		delete wrapped.callback;
		delete wrapped.editorCallback;

		if (callback) {
			wrapped.checkCallback = (checking) => {
				if (!this.active) return false;
				if (!checking) callback();
				return true;
			};
		} else if (checkCallback) {
			wrapped.checkCallback = (checking) =>
				this.active && checkCallback(checking);
		}

		if (editorCallback) {
			wrapped.editorCheckCallback = (checking, editor, ctx) => {
				if (!this.active) return false;
				if (!checking) editorCallback(editor, ctx);
				return true;
			};
		} else if (editorCheckCallback) {
			wrapped.editorCheckCallback = (checking, editor, ctx) =>
				this.active && editorCheckCallback(checking, editor, ctx);
		}

		this.ctx.plugin.addCommand(wrapped);
	}

	/** Adds a ribbon icon that is removed when the feature is switched off. */
	protected addRibbonIcon(
		icon: string,
		title: string,
		callback: (evt: MouseEvent) => void,
	): HTMLElement {
		const el = this.ctx.plugin.addRibbonIcon(icon, title, callback);
		this.register(() => el.remove());
		return el;
	}

	/**
	 * Registers a view type for the feature's lifetime. Switching the feature
	 * off closes every open view of this type.
	 */
	protected addView(type: string, creator: ViewCreator): void {
		const { plugin, app } = this.ctx;
		let creators = viewCreators.get(plugin);
		if (!creators) {
			creators = new Map();
			viewCreators.set(plugin, creators);
		}
		const table = creators;
		if (!table.has(type)) {
			plugin.registerView(
				type,
				(leaf) => table.get(type)?.(leaf) ?? new InertView(leaf, type),
			);
		}
		table.set(type, creator);
		this.register(() => {
			table.set(type, null);
			app.workspace.detachLeavesOfType(type);
		});
	}

	/**
	 * Adds an editor suggest for the feature's lifetime. `key` must be unique
	 * per suggest, such as the feature id.
	 */
	protected addEditorSuggest<T>(key: string, suggest: EditorSuggest<T>): void {
		const { plugin, app } = this.ctx;
		let delegates = suggestDelegates.get(plugin);
		if (!delegates) {
			delegates = new Map();
			suggestDelegates.set(plugin, delegates);
		}
		let delegate = delegates.get(key);
		if (!delegate) {
			delegate = new SuggestDelegate(app);
			delegates.set(key, delegate);
			plugin.registerEditorSuggest(delegate);
		}
		const slot = delegate;
		slot.current = suggest;
		this.register(() => {
			slot.current = null;
			slot.close();
		});
	}

	/** Adds a status bar item that is removed when the feature is switched off. */
	protected addStatusBarItem(): HTMLElement {
		const el = this.ctx.plugin.addStatusBarItem();
		this.register(() => el.remove());
		return el;
	}
}
