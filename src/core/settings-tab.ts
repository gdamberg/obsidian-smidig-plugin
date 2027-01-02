import {
	App,
	PluginSettingTab,
	SettingDefinition,
	SettingDefinitionItem,
	SettingDefinitionRender,
	SettingDefinitionGroup,
	SettingDefinitionPage,
	SettingGroupItem,
} from 'obsidian';
import type SmidigPlugin from '../main';
import { groupByCategory } from './categories';
import type {
	FeatureDefinition,
	FeatureRenderSetting,
	FeatureSettingItem,
	FeatureSettingsApi,
	FeatureSettingsGroup,
	FeatureSettingsPage,
} from './feature';

const ENABLED = 'enabled';
const SETTINGS_PREFIX = 'settings.';

/**
 * Declarative settings. A toggle-only feature is one toggle on the main page.
 * A feature with settings is a link to a subpage that holds its toggle and
 * rows, and the link shows whether the feature is on. Control keys are
 * `<feature id>.enabled` and `<feature id>.settings.<name>`; feature ids never
 * contain a dot.
 */
export class SmidigSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private readonly plugin: SmidigPlugin,
	) {
		super(app, plugin);
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const { features } = this.plugin;
		return groupByCategory(features.definitions).map(
			({ heading, items }): SettingDefinitionGroup => ({
				type: 'group',
				heading,
				items: items.map((def) => this.rowFor(def)),
			}),
		);
	}

	/** A toggle for a toggle-only feature, else a link to its subpage. */
	private rowFor(def: FeatureDefinition): SettingGroupItem {
		const { features } = this.plugin;
		const toggle: SettingDefinition = {
			name: def.settings?.length ? `Enable ${def.name.toLowerCase()}` : def.name,
			desc: def.description,
			control: { type: 'toggle', key: `${def.id}.${ENABLED}` },
		};
		if (!def.settings?.length) return toggle;

		// A feature with settings gets a subpage holding its toggle and rows,
		// which keeps the main page short.
		return {
			type: 'page',
			name: def.name,
			desc: def.description,
			displayValue: () => (features.isEnabled(def.id) ? 'On' : 'Off'),
			items: [toggle, ...def.settings.map((item) => this.scope(def.id, item))],
		};
	}

	getControlValue(key: string): unknown {
		const { id, rest } = splitKey(key);
		const { features } = this.plugin;
		if (rest === ENABLED) return features.isEnabled(id);
		return features.getSetting(id, rest.slice(SETTINGS_PREFIX.length));
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const { id, rest } = splitKey(key);
		const { features } = this.plugin;
		if (rest === ENABLED) {
			await features.setEnabled(id, value === true);
			this.refreshDomState();
		} else {
			await features.setSetting(
				id,
				rest.slice(SETTINGS_PREFIX.length),
				value,
			);
		}
	}

	/**
	 * Prefixes control keys with the feature, and hides rows, groups and
	 * pages while the feature is off.
	 */
	private scope(id: string, item: FeatureSettingItem): SettingDefinitionItem {
		const own = 'visible' in item ? item.visible : undefined;
		const visible = () =>
			this.plugin.features.isEnabled(id) &&
			(typeof own === 'function' ? own() : (own ?? true));

		if (isGroup(item)) {
			const group: SettingDefinitionGroup = {
				...item,
				visible,
				items: item.items.map((i) => this.scope(id, i) as SettingGroupItem),
			};
			return group;
		}
		if (isPage(item)) {
			const page: SettingDefinitionPage = {
				...item,
				visible,
				items: item.items.map((i) => this.scope(id, i)),
			};
			return page;
		}

		if (isRender(item)) {
			const custom = item;
			const api: FeatureSettingsApi = {
				app: this.app,
				get: (key) => this.plugin.features.getSetting(id, key),
				set: (key, value) => this.plugin.features.setSetting(id, key, value),
			};
			const row: SettingDefinitionRender = {
				...custom,
				visible,
				render: (setting, group) => custom.render(setting, group, api),
			};
			return row;
		}

		const scoped: SettingDefinition = { ...item, visible };
		if (item.control) {
			scoped.control = {
				...item.control,
				key: `${id}.${SETTINGS_PREFIX}${item.control.key}`,
			};
		}
		return scoped;
	}
}

function isGroup(item: FeatureSettingItem): item is FeatureSettingsGroup {
	return 'items' in item && item.type === 'group';
}

function isPage(item: FeatureSettingItem): item is FeatureSettingsPage {
	return 'items' in item && item.type === 'page';
}

function isRender(item: FeatureSettingItem): item is FeatureRenderSetting {
	return 'render' in item && typeof item.render === 'function';
}

function splitKey(key: string): { id: string; rest: string } {
	const dot = key.indexOf('.');
	return { id: key.slice(0, dot), rest: key.slice(dot + 1) };
}
