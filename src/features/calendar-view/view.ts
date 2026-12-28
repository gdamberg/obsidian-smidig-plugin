import { ItemView, Keymap, moment, Notice, setIcon, TFile, WorkspaceLeaf } from 'obsidian';
import {
	dateOfNote,
	findDailyNote,
	getDailyNoteConfig,
	getOrCreateDailyNote,
} from './daily-notes';
import { EventsPanel, PanelHost } from './events-panel';
import { firstDayNumber, FirstDay, Moment, monthGrid, weekdayNames } from './month';

export const VIEW_TYPE = 'smidig-calendar';
const CLS = 'smidig-calendar';

/** What the view needs from its feature. */
export interface CalendarHost extends PanelHost {
	firstDay(): FirstDay;
	showWeekNumbers(): boolean;
}

export class CalendarView extends ItemView {
	private month: Moment = moment().startOf('month');
	private selected: Moment | null = null;
	private renderedDay = '';
	private calendarEl!: HTMLElement;
	private panel!: EventsPanel;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly host: CalendarHost,
	) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE;
	}

	getDisplayText(): string {
		return 'Calendar';
	}

	getIcon(): string {
		return 'calendar-days';
	}

	onOpen(): Promise<void> {
		this.contentEl.addClass(CLS);
		this.calendarEl = this.contentEl.createDiv();
		this.panel = new EventsPanel(
			this.app,
			this.contentEl.createDiv(),
			this.host,
		);

		const redraw = () => this.render();
		this.registerEvent(this.app.vault.on('create', redraw));
		this.registerEvent(this.app.vault.on('delete', redraw));
		this.registerEvent(this.app.vault.on('rename', redraw));
		this.registerEvent(
			this.app.workspace.on('file-open', (file) => this.follow(file)),
		);
		this.follow(this.app.workspace.getActiveFile());
		this.render();
		if (!this.selected) void this.panel.load(moment());
		// Events change outside Obsidian, so look again now and then.
		this.registerInterval(
			window.setInterval(() => void this.panel.reload(), 5 * 60 * 1000),
		);
		// After midnight the highlighted "today" is out of date.
		this.registerInterval(
			window.setInterval(() => {
				if (this.renderedDay !== moment().format('YYYY-MM-DD')) this.render();
			}, 60 * 1000),
		);
		return Promise.resolve();
	}

	/** Moves the selection to the open note, if it is a daily note. */
	private follow(file: TFile | null): void {
		const config = getDailyNoteConfig(this.app);
		const date = file && config ? dateOfNote(config, file) : null;
		if (!date || this.selected?.isSame(date, 'day')) return;
		this.select(date);
	}

	/** Selects a day: highlights it, shows its month and loads its events. */
	private select(date: Moment): void {
		this.selected = date;
		this.month = date.clone().startOf('month');
		this.render();
		void this.panel?.load(date);
	}

	/** Redraws the calendar and the events, after a setting changed. */
	refresh(): void {
		this.render();
		void this.panel.reload();
	}

	/** Redraws the month. */
	render(): void {
		const contentEl = this.calendarEl;
		contentEl.empty();

		const config = getDailyNoteConfig(this.app);
		const firstDay = firstDayNumber(this.host.firstDay());
		const today = moment();
		this.renderedDay = today.format('YYYY-MM-DD');

		const header = contentEl.createDiv({ cls: `${CLS}-header` });
		header.createDiv({
			cls: `${CLS}-title`,
			text: this.month.format('MMMM YYYY'),
		});
		const nav = header.createDiv({ cls: `${CLS}-nav` });
		this.navButton(nav, 'chevron-left', 'Previous month', () =>
			this.go(this.month.clone().subtract(1, 'month')),
		);
		// Like the arrows, this only moves the calendar. The selection stays with the open note.
		this.navButton(nav, 'locate-fixed', 'This month', () =>
			this.go(today.clone().startOf('month')),
		);
		this.navButton(nav, 'chevron-right', 'Next month', () =>
			this.go(this.month.clone().add(1, 'month')),
		);

		const weeks = this.host.showWeekNumbers();
		const grid = contentEl.createDiv({ cls: `${CLS}-grid` });
		grid.toggleClass('has-weeks', weeks);
		if (weeks) grid.createDiv({ cls: `${CLS}-weekday` });
		for (const name of weekdayNames(firstDay)) {
			grid.createDiv({ cls: `${CLS}-weekday`, text: name });
		}
		monthGrid(this.month, firstDay).forEach((date, i) => {
			if (weeks && i % 7 === 0) {
				// ISO week of the row's fourth day, so the number is right whichever day the week starts on.
				const middle = date.clone().add(3, 'days');
				grid.createDiv({ cls: `${CLS}-week`, text: String(middle.isoWeek()) });
			}
			const cell = grid.createDiv({
				cls: `${CLS}-day`,
				text: String(date.date()),
			});
			cell.toggleClass('is-outside', !date.isSame(this.month, 'month'));
			cell.toggleClass('is-weekend', date.day() === 0 || date.day() === 6);
			cell.toggleClass('is-today', date.isSame(today, 'day'));
			cell.toggleClass('is-selected', !!this.selected?.isSame(date, 'day'));
			cell.toggleClass(
				'has-note',
				!!config && !!findDailyNote(this.app, config, date),
			);
			cell.onClickEvent((evt) => void this.openDay(date, evt));
		});
	}

	private navButton(
		parent: HTMLElement,
		icon: string,
		label: string,
		onClick: () => void,
	): void {
		const button = parent.createDiv({
			cls: 'clickable-icon',
			attr: { 'aria-label': label },
		});
		setIcon(button, icon);
		button.onClickEvent(onClick);
	}

	private go(month: Moment): void {
		this.month = month;
		this.render();
	}

	/** Not called `open`: View has an internal method of that name. */
	private async openDay(date: Moment, evt: MouseEvent): Promise<void> {
		const config = getDailyNoteConfig(this.app);
		if (!config) {
			new Notice('Turn on the core Daily notes plugin to use the calendar.');
			return;
		}
		this.select(date);
		try {
			const file = await getOrCreateDailyNote(this.app, date);
			if (!file) return;
			await this.app.workspace
				.getLeaf(Keymap.isModEvent(evt))
				.openFile(file);
		} catch (error) {
			console.error('Smidig: could not open the daily note', error);
			new Notice('Could not open the daily note.');
		}
	}
}
