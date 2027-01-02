import { App, moment, normalizePath, Notice, TFile } from 'obsidian';
import type { Moment } from './month';

export interface DailyNoteConfig {
	folder: string;
	format: string;
}

/** The core Daily notes plugin. It has no public API, so every member is optional. */
interface CoreDailyNotes {
	options?: Partial<DailyNoteConfig>;
	getFormat?(): string;
	/** Finds or creates the note for a date, as the "Open today's note" command does. */
	getDailyNote?(date: Moment): Promise<TFile | null | undefined>;
}

function corePlugin(app: App): CoreDailyNotes | null {
	const internal = (
		app as unknown as {
			internalPlugins?: {
				getEnabledPluginById?(id: string): CoreDailyNotes | null;
			};
		}
	).internalPlugins;
	return internal?.getEnabledPluginById?.('daily-notes') ?? null;
}

/** The core Daily notes plugin's settings, or null while it is switched off. */
export function getDailyNoteConfig(app: App): DailyNoteConfig | null {
	const plugin = corePlugin(app);
	if (!plugin) return null;
	const options = plugin.options ?? {};
	return {
		folder: options.folder?.trim() ?? '',
		format: plugin.getFormat?.() || options.format?.trim() || 'YYYY-MM-DD',
	};
}

export function dailyNotePath(config: DailyNoteConfig, date: Moment): string {
	return normalizePath(`${config.folder}/${date.format(config.format)}.md`);
}

export function findDailyNote(
	app: App,
	config: DailyNoteConfig,
	date: Moment,
): TFile | null {
	return app.vault.getFileByPath(dailyNotePath(config, date));
}

/** The date a daily note is for, or null if the file isn't one. */
export function dateOfNote(config: DailyNoteConfig, file: TFile): Moment | null {
	// A folder of "/" means the vault root.
	const folder = config.folder.replace(/^\/+|\/+$/g, '');
	const prefix = folder ? normalizePath(folder) + '/' : '';
	if (file.extension !== 'md' || !file.path.startsWith(prefix)) return null;
	const name = file.path.slice(prefix.length, -'.md'.length);
	const date = moment(name, config.format, true);
	return date.isValid() ? date : null;
}

/**
 * The daily note for `date`, created first if needed. Asks the core plugin to
 * do it, so the folder, name and template follow its settings exactly. Returns
 * null if the core plugin could not (it has already shown a notice).
 */
export async function getOrCreateDailyNote(
	app: App,
	date: Moment,
): Promise<TFile | null> {
	const core = corePlugin(app);
	if (!core?.getDailyNote) {
		new Notice('Calendar view is off because this version of Obsidian is not supported.');
		return null;
	}
	return (await core.getDailyNote(date.clone())) ?? null;
}
