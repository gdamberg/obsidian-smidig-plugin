import { setIcon, type App } from 'obsidian';
import { EventModal, timeText } from './event-modal';
import { CalendarEvent, calendarColor, readEvents } from './eventkit';
import type { Moment } from './month';

const CLS = 'smidig-calendar-events';

/** What the panel needs from its feature. */
export interface PanelHost {
	/** Ids of the calendars the user switched off. */
	hiddenCalendars(): string[];
	/** Writes events into the daily note for `day`. */
	addEvents(events: CalendarEvent[], day: Moment): Promise<void>;
}

/** The selected day's events, shown below the month. */
export class EventsPanel {
	/** Bumped on every load, so a slow answer for an earlier day is dropped. */
	private run = 0;
	private day: Moment | null = null;

	constructor(
		private readonly app: App,
		private readonly el: HTMLElement,
		private readonly host: PanelHost,
	) {
		el.addClass(CLS);
	}

	/** Looks again at the current day, without blanking the list while it waits. */
	reload(): Promise<void> {
		return this.load(undefined, true);
	}

	/** Shows `day`, or reloads the current day when none is given. */
	async load(day?: Moment, keepShown = false): Promise<void> {
		if (day) this.day = day.clone();
		const shown = this.day;
		if (!shown) return;
		const run = ++this.run;

		const start = shown.clone().startOf('day');
		const end = shown.clone().add(1, 'day').startOf('day');
		if (!keepShown) {
			this.header(shown);
			this.el.createDiv({ cls: `${CLS}-note`, text: 'Loading events…' });
		} else {
			// The list stays; the refresh button spins until the answer arrives.
			this.el.querySelector(`.${CLS}-refresh`)?.addClass('is-loading');
		}

		const result = await readEvents(start.toDate(), end.toDate());
		if (run !== this.run) return;

		if (!result.ok) {
			this.header(shown);
			this.el.createDiv({
				cls: `${CLS}-note`,
				text:
					result.reason === 'access'
						? 'Obsidian is not allowed to read your calendar. Allow it in System Settings → Privacy & Security → Calendars.'
						: `Could not read your calendar. ${result.detail ?? ''}`,
			});
			return;
		}
		const hidden = new Set(this.host.hiddenCalendars());
		const events = result.events.filter((e) => !hidden.has(e.calendar.id));
		this.header(shown, events);
		this.renderEvents(events, shown);
	}

	/** Clears the panel and writes the day heading, with a refresh button and, when there are events, one that adds them all to the note. */
	private header(day: Moment, events: CalendarEvent[] = []): void {
		this.el.empty();
		const row = this.el.createDiv({ cls: `${CLS}-header` });
		row.createDiv({ cls: `${CLS}-day`, text: day.format('dddd D MMMM') });
		const buttons = row.createDiv({ cls: `${CLS}-buttons` });

		const refresh = buttons.createDiv({
			cls: `clickable-icon ${CLS}-refresh`,
			attr: { 'aria-label': 'Refresh events' },
		});
		setIcon(refresh, 'refresh-cw');
		refresh.onClickEvent(() => void this.reload());

		if (events.length === 0) return;
		const add = buttons.createDiv({
			cls: 'clickable-icon',
			attr: { 'aria-label': 'Add these events to the daily note' },
		});
		setIcon(add, 'calendar-plus');
		add.onClickEvent(() => void this.host.addEvents(events, day));
	}

	private renderEvents(events: CalendarEvent[], shown: Moment): void {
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
			row.onClickEvent(() =>
				new EventModal(
					this.app,
					event,
					// The note for the day being viewed.
					() => void this.host.addEvents([event], shown),
				).open(),
			);
		}
	}
}
