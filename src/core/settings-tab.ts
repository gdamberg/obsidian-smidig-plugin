import {
	App,
	PluginSettingTab,
	SettingDefinition,
	SettingDefinitionItem,
	SettingDefinitionRender,
	SettingGroupItem,
} from 'obsidian';
import type SmidigPlugin from '../main';
import type { FeatureRenderSetting, FeatureSettingsApi } from './feature';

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
		const items: SettingGroupItem[] = [];

		for (const def of features.definitions) {
			const toggle: SettingDefinition = {
				name: def.settings?.length
					? `Enable ${def.name.toLowerCase()}`
					: def.name,
				desc: def.description,
				control: { type: 'toggle', key: `${def.id}.${ENABLED}` },
			};

			if (!def.settings?.length) {
				items.push(toggle);
				continue;
			}

			// A feature with settings gets a subpage holding its toggle and rows,
			// which keeps the main page short.
			items.push({
				type: 'page',
				name: def.name,
				desc: def.description,
				displayValue: () => (features.isEnabled(def.id) ? 'On' : 'Off'),
				items: [toggle, ...def.settings.map((item) => this.scope(def.id, item))],
			});
		}

		return [{ type: 'group', heading: 'Features', items }];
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

	/** Prefixes the control key with the feature and hides the row while it is off. */
	private scope(
		id: string,
		item: SettingDefinition | FeatureRenderSetting,
	): SettingDefinition {
		const own = item.visible;
		const visible = () =>
			this.plugin.features.isEnabled(id) &&
			(typeof own === 'function' ? own() : (own ?? true));

		if ('render' in item && item.render) {
			const custom = item;
			const api: FeatureSettingsApi = {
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

function splitKey(key: string): { id: string; rest: string } {
	const dot = key.indexOf('.');
	return { id: key.slice(0, dot), rest: key.slice(dot + 1) };
}
