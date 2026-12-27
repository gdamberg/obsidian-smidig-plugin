import type { App } from 'obsidian';
import { EventModal, timeText } from './event-modal';
import { CalendarEvent, calendarColor, readEvents } from './eventkit';
import type { Moment } from './month';

const CLS = 'smidig-calendar-events';

/** The selected day's events, shown below the month. */
export class EventsPanel {
	/** Bumped on every load, so a slow answer for an earlier day is dropped. */
	private run = 0;
	private day: Moment | null = null;

	constructor(
		private readonly app: App,
		private readonly el: HTMLElement,
		/** Ids of the calendars the user switched off. */
		private readonly hidden: () => string[],
	) {
		el.addClass(CLS);
	}

	/** Shows `day`, or reloads the current day when none is given. */
	async load(day?: Moment): Promise<void> {
		if (day) this.day = day.clone();
		const shown = this.day;
		if (!shown) return;
		const run = ++this.run;

		const start = shown.clone().startOf('day');
		const end = shown.clone().add(1, 'day').startOf('day');
		this.el.empty();
		this.el.createDiv({
			cls: `${CLS}-day`,
			text: shown.format('dddd D MMMM'),
		});
		this.el.createDiv({ cls: `${CLS}-note`, text: 'Loading events…' });

		const result = await readEvents(start.toDate(), end.toDate());
		if (run !== this.run) return;

		this.el.empty();
		this.el.createDiv({
			cls: `${CLS}-day`,
			text: shown.format('dddd D MMMM'),
		});
		if (!result.ok) {
			this.el.createDiv({
				cls: `${CLS}-note`,
				text:
					result.reason === 'access'
						? 'Obsidian is not allowed to read your calendar. Allow it in System Settings → Privacy & Security → Calendars.'
						: `Could not read your calendar. ${result.detail ?? ''}`,
			});
			return;
		}
		const hidden = new Set(this.hidden());
		this.renderEvents(
			result.events.filter((e) => !hidden.has(e.calendar.id)),
		);
	}

	private renderEvents(events: CalendarEvent[]): void {
		if (events.length === 0) {
			this.el.createDiv({ cls: `${CLS}-note`, text: 'No events.' });
			return;
		}
		// All-day events first, then by start time.
		const sorted = [...events].sort(
			(a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start,
		);
		for (const event of sorted) {
			const row = this.el.createDiv({ cls: `${CLS}-event` });
			const bar = row.createDiv({ cls: `${CLS}-bar` });
			bar.style.backgroundColor = calendarColor(event.calendar);
			const text = row.createDiv({ cls: `${CLS}-text` });
			text.createDiv({ cls: `${CLS}-title`, text: event.title });
			text.createDiv({ cls: `${CLS}-time`, text: timeText(event) });
			if (event.location) {
				text.createDiv({ cls: `${CLS}-location`, text: event.location });
			}
			row.onClickEvent(() => new EventModal(this.app, event).open());
		}
	}
}
