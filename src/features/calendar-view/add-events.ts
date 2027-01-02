import { App, Notice } from 'obsidian';
import { getOrCreateDailyNote } from './daily-notes';
import { Entry, EntryOptions, renderEntry } from './entry';
import type { CalendarEvent } from '../../core/eventkit/eventkit';
import { loadTemplate } from './template';
import { insertEntry, InsertOptions } from './insert';
import type { Moment } from './month';

/** The settings that decide how events are written into a daily note. */
export interface AddSettings extends Omit<EntryOptions, 'template'> {
	/** Path of a note to use as the entry template. Empty: the built-in one. */
	templateFile: string;
	sectionHeading: string;
	/** "1" to "6". Stored as text because dropdowns store text. */
	headingLevel: string;
	/** Where a new event goes in the section: by its time, or at the end or the top. */
	order: 'time' | 'end' | 'top';
	skipExisting: boolean;
}

/** An event that started before `day` is, for that day, an all-day entry. */
function forDay(event: CalendarEvent, day: Moment): CalendarEvent {
	const startedEarlier = event.start < day.clone().startOf('day').unix();
	return startedEarlier ? { ...event, allDay: true } : event;
}

/**
 * Writes one event into the daily note for `day`, creating the note if
 * needed, and says what happened. An event already in the note can be skipped.
 */
export async function addEvent(
	app: App,
	settings: AddSettings,
	event: CalendarEvent,
	day: Moment,
): Promise<void> {
	const file = await getOrCreateDailyNote(app, day);
	if (!file) return;

	const options: InsertOptions = {
		heading: settings.sectionHeading.trim(),
		level: Math.min(6, Math.max(1, Number(settings.headingLevel) || 2)),
		placement: settings.order === 'top' ? 'top' : 'end',
		orderByTime: settings.order === 'time',
	};
	const template = await loadTemplate(app, settings.templateFile);
	const entry: Entry = renderEntry(forDay(event, day), { ...settings, template });
	const firstLine = entry.text.split('\n')[0]?.trim() ?? '';
	let added = false;

	try {
		await app.vault.process(file, (text) => {
			// Whole lines, so "### 10:00 Standup" is not found in "### 10:00 Standup weekly".
			const there = text.split('\n').some((l) => l.trim() === firstLine);
			if (settings.skipExisting && firstLine && there) return text;
			added = true;
			return insertEntry(text, entry, options);
		});
	} catch (error) {
		console.error('Smidig: could not write the event to the daily note', error);
		new Notice('Could not write to the daily note.');
		return;
	}

	new Notice(
		added
			? `Added "${event.title}" to ${file.basename}.`
			: `"${event.title}" is already in ${file.basename}.`,
	);
}
