import { moment, setIcon, type App } from 'obsidian';
import { EventModal, timeText } from './event-modal';
import { CalendarEvent, calendarColor, readEvents, readReminders } from '../../core/eventkit/eventkit';
import type { Moment } from './month';
import { reminderLink } from '../../core/eventkit/reminder';
import { type ReminderRow, remindersForDay } from './reminders';

const CLS = 'smidig-calendar-events';

/** What the panel needs from its feature. */
export interface PanelHost {
	/** Ids of the calendars the user switched off. */
	hiddenCalendars(): string[];
	/** Whether to list the day's reminders. */
	showReminders(): boolean;
	/** Ids of the reminder lists the user switched off. */
	hiddenReminderLists(): string[];
	showOverdueReminders(): boolean;
	showCompletedReminders(): boolean;
	/** Writes one event into the daily note for `day`. */
	addEvent(event: CalendarEvent, day: Moment): Promise<void>;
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
			// Reminders have their own permission, so they can still work.
			if (this.host.showReminders()) void this.loadReminders(shown, run);
			return;
		}
		const hidden = new Set(this.host.hiddenCalendars());
		const events = result.events.filter((e) => !hidden.has(e.calendar.id));
		this.header(shown);
		this.renderEvents(events, shown);
		if (this.host.showReminders()) void this.loadReminders(shown, run);
	}

	/**
	 * Adds the reminders below the events. They load after the events, so a
	 * slow answer or a missing permission never holds the events back.
	 */
	private async loadReminders(shown: Moment, run: number): Promise<void> {
		const section = this.el.createDiv({ cls: `${CLS}-reminders` });
		section.createDiv({ cls: `${CLS}-section`, text: 'Reminders' });
		const note = section.createDiv({ cls: `${CLS}-note`, text: 'Loading reminders…' });

		const start = shown.clone().startOf('day').toDate();
		const end = shown.clone().add(1, 'day').startOf('day').toDate();
		const overdue = this.host.showOverdueReminders();
		// Earlier reminders only appear on today, so other days don't need them fetched.
		const fetchOverdue = overdue && shown.isSame(moment(), 'day');
		const completed = this.host.showCompletedReminders();
		const result = await readReminders(start, end, fetchOverdue, completed);
		if (run !== this.run) return;

		if (!result.ok) {
			note.setText(
				result.reason === 'access'
					? 'Obsidian is not allowed to read your reminders. Allow it in System Settings → Privacy & Security → Reminders.'
					: `Could not read your reminders. ${result.detail ?? ''}`,
			);
			return;
		}
		const rows = remindersForDay(result.reminders, {
			start,
			end,
			now: new Date(),
			showOverdue: overdue,
			showCompleted: completed,
			hiddenLists: this.host.hiddenReminderLists(),
		});
		if (rows.length === 0) {
			note.setText('No reminders.');
			return;
		}
		note.remove();
		for (const row of rows) this.renderReminder(section, row);
	}

	private renderReminder(parent: HTMLElement, { reminder, overdue }: ReminderRow): void {
		const row = parent.createDiv({ cls: `${CLS}-reminder` });
		row.toggleClass('is-done', reminder.completed);
		row.toggleClass('is-overdue', overdue);
		const ring = row.createDiv({ cls: `${CLS}-ring` });
		// The styles tone the list colour down, so it only tints the circle.
		ring.setCssProps({ '--smidig-list-color': calendarColor(reminder.list) });
		if (reminder.completed) setIcon(ring, 'check');
		const text = row.createDiv({ cls: `${CLS}-text` });
		text.createDiv({ cls: `${CLS}-title`, text: reminder.title });
		const due = moment.unix(reminder.due);
		const when = reminder.hasTime ? due.format('LT') : 'All day';
		text.createDiv({
			cls: `${CLS}-time`,
			// An earlier day needs its date, or "All day" says nothing.
			text: overdue && !due.isSame(moment(), 'day') ? `${due.format('D MMM')}, ${when}` : when,
		});
		// Opens the reminder in the Reminders app. Nothing is changed here.
		row.onClickEvent(() => activeWindow.open(reminderLink(reminder.id)));
	}

	/** Clears the panel and writes the day heading, with a refresh button. */
	private header(day: Moment): void {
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
					() => void this.host.addEvent(event, shown),
				).open(),
			);
		}
	}
}
