import { App, Modal, moment, setIcon } from 'obsidian';
import type { CalendarEvent } from '../../core/eventkit/eventkit';
import { findMeetingLink } from './meeting-link';
import { plainNotes, splitLinks } from './notes-text';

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

		if (event.url) {
			const line = contentEl.createDiv({ cls: 'smidig-calendar-modal-url' });
			this.link(line, event.url, event.url);
		}

		const notes = event.notes ? plainNotes(event.notes) : '';
		if (notes) this.notes(contentEl, notes);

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

		this.row(rows, 'file-plus', 'Create event note', this.onCreateNote, true);
	}

	/** The event's own notes, as text with clickable links. Long notes scroll. */
	private notes(parent: HTMLElement, text: string): void {
		const el = parent.createDiv({ cls: 'smidig-calendar-modal-notes' });
		for (const part of splitLinks(text)) {
			if (!part.url) {
				el.appendText(part.text);
				continue;
			}
			this.link(el, part.text, part.url);
		}
	}

	/** A link that opens in the browser. */
	private link(parent: HTMLElement, text: string, url: string): void {
		const link = parent.createEl('a', { text, href: url });
		link.onClickEvent((evt) => {
			evt.preventDefault();
			window.open(url);
		});
	}

	private row(
		parent: HTMLElement,
		icon: string,
		text: string,
		onClick: () => void,
		primary = false,
	): void {
		const row = parent.createDiv({ cls: 'smidig-calendar-modal-row' });
		row.toggleClass('is-primary', primary);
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
