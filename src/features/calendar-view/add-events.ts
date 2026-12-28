import { App, Notice } from 'obsidian';
import { getOrCreateDailyNote } from './daily-notes';
import { Entry, EntryOptions, renderEntry } from './entry';
import type { CalendarEvent } from './eventkit';
import { insertEntry, InsertOptions } from './insert';
import type { Moment } from './month';

/** The settings that decide how events are written into a daily note. */
export interface AddSettings extends EntryOptions {
	sectionHeading: string;
	/** "1" to "6". Stored as text because dropdowns store text. */
	headingLevel: string;
	placement: 'top' | 'end';
	orderByTime: boolean;
	skipExisting: boolean;
}

const plural = (n: number) => `${n} event${n === 1 ? '' : 's'}`;

/** Events in the order they are written: all-day first, then by start time. */
function inOrder(events: CalendarEvent[], byTime: boolean): CalendarEvent[] {
	if (!byTime) return events;
	return [...events].sort(
		(a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start,
	);
}

/**
 * Writes `events` into the daily note for `day`, creating the note if needed,
 * and says what happened. Events already in the note can be skipped.
 */
export async function addEvents(
	app: App,
	settings: AddSettings,
	events: CalendarEvent[],
	day: Moment,
): Promise<void> {
	if (events.length === 0) {
		new Notice('There are no events to add.');
		return;
	}
	const file = await getOrCreateDailyNote(app, day);
	if (!file) return;

	const options: InsertOptions = {
		heading: settings.sectionHeading.trim(),
		level: Math.min(6, Math.max(1, Number(settings.headingLevel) || 2)),
		placement: settings.placement,
		orderByTime: settings.orderByTime,
	};
	let added = 0;
	let skipped = 0;

	try {
		await app.vault.process(file, (text) => {
			for (const event of inOrder(events, settings.orderByTime)) {
				const entry: Entry = renderEntry(event, settings);
				const firstLine = entry.text.split('\n')[0]?.trim() ?? '';
				if (settings.skipExisting && firstLine && text.includes(firstLine)) {
					skipped++;
					continue;
				}
				text = insertEntry(text, entry, options);
				added++;
			}
			return text;
		});
	} catch (error) {
		console.error('Smidig: could not write events to the daily note', error);
		new Notice('Could not write to the daily note.');
		return;
	}

	if (added === 0) {
		new Notice(`${plural(skipped)} already in ${file.basename}.`);
	} else {
		const extra = skipped > 0 ? `, ${skipped} already there` : '';
		new Notice(`Added ${plural(added)} to ${file.basename}${extra}.`);
	}
}
