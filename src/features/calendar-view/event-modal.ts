import { App, ButtonComponent, Modal, moment, setIcon } from 'obsidian';
import type { CalendarEvent } from './eventkit';
import { findMeetingLink } from './meeting-link';

export function timeText(event: CalendarEvent): string {
	if (event.allDay) return 'All day';
	const fmt = (s: number) => moment.unix(s).format('LT');
	return `${fmt(event.start)} – ${fmt(event.end)}`;
}

/** The popup that opens when an event in the panel is selected. */
export class EventModal extends Modal {
	constructor(
		app: App,
		private readonly event: CalendarEvent,
		private readonly onCreateNote: () => void,
	) {
		super(app);
	}

	onOpen(): void {
		const { event, contentEl } = this;
		this.setTitle(event.title);
		contentEl.addClass('smidig-calendar-modal');

		const when = moment.unix(event.start).format('dddd D MMMM');
		contentEl.createDiv({
			cls: 'smidig-calendar-modal-meta',
			text: `${when}, ${timeText(event)}`,
		});
		if (event.location && !findMeetingLink(event)) {
			contentEl.createDiv({
				cls: 'smidig-calendar-modal-meta',
				text: event.location,
			});
		}
		contentEl.createDiv({
			cls: 'smidig-calendar-modal-meta',
			text: event.calendar.title,
		});

		const rows = contentEl.createDiv({ cls: 'smidig-calendar-modal-rows' });
		const meeting = findMeetingLink(event);
		if (meeting) {
			this.row(rows, 'video', meeting.label, () => window.open(meeting.url));
		}
		this.row(rows, 'calendar', 'Open in Calendar', () =>
			window.open(
				`ical://ekevent/${encodeURIComponent(event.id)}?method=show&options=more`,
			),
		);

		new ButtonComponent(contentEl.createDiv({ cls: 'smidig-calendar-modal-actions' }))
			.setButtonText('Create event note')
			.setCta()
			.onClick(() => {
				this.onCreateNote();
				this.close();
			});
	}

	private row(
		parent: HTMLElement,
		icon: string,
		text: string,
		onClick: () => void,
	): void {
		const row = parent.createDiv({ cls: 'smidig-calendar-modal-row' });
		setIcon(row.createSpan(), icon);
		row.createSpan({ text });
		row.onClickEvent(() => {
			onClick();
			this.close();
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
