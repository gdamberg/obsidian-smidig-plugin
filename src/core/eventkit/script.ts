/**
 * JavaScript for Automation, run with `osascript -l JavaScript`. It reads
 * events through EventKit, which expands recurring events and knows which
 * invitations were declined. It only reads, and prints one line of JSON.
 *
 * Arguments: "events" <start seconds> <end seconds>, "calendars",
 * "reminders" <start seconds> <end seconds> <overdue 0|1> <completed 0|1>, or
 * "reminder-lists", "reminders-access" (only asks for access), "reminders-status" (never asks), or
 * "create-reminder" <JSON>, which adds one new reminder and changes nothing else. The first run of each kind asks macOS for access to
 * calendars or reminders, which shows a dialog.
 */
export const EVENTKIT_SCRIPT = String.raw`
ObjC.import('EventKit');
ObjC.import('Foundation');

function str(value) {
	try {
		const v = ObjC.unwrap(value);
		return typeof v === 'string' ? v : null;
	} catch (e) {
		return null;
	}
}

function hex(color) {
	try {
		const c = color.colorUsingColorSpace($.NSColorSpace.sRGBColorSpace);
		const part = (x) => Math.round(Number(x) * 255).toString(16).padStart(2, '0');
		return '#' + part(c.redComponent) + part(c.greenComponent) + part(c.blueComponent);
	} catch (e) {
		return null;
	}
}

function list(array) {
	const out = [];
	try {
		const n = Number(array.count);
		for (let i = 0; i < n; i++) out.push(array.objectAtIndex(i));
	} catch (e) {}
	return out;
}

function seconds(date) {
	return Number(date.timeIntervalSince1970);
}

function calendarInfo(calendar) {
	return {
		id: str(calendar.calendarIdentifier),
		title: str(calendar.title),
		color: hex(calendar.color),
	};
}

// 0 not asked, 1 restricted, 2 denied, 3 allowed, 4 write only
// kind is 'events' or 'reminders'.
function access(store, kind) {
	const type = kind === 'reminders' ? $.EKEntityTypeReminder : $.EKEntityTypeEvent;
	let status = Number($.EKEventStore.authorizationStatusForEntityType(type));
	if (status !== 0) return status;

	let answered = false;
	const done = () => { answered = true; };
	const full = kind === 'reminders'
		? 'requestFullAccessToRemindersWithCompletion'
		: 'requestFullAccessToEventsWithCompletion';
	if (typeof store[full] === 'function') {
		store[full](done);
	} else {
		store.requestAccessToEntityTypeCompletion(type, done);
	}
	// The answer is also visible in the status, which does not depend on macOS
	// calling back, so stop as soon as either shows it.
	wait(
		() => answered || Number($.EKEventStore.authorizationStatusForEntityType(type)) !== 0,
		120,
	);
	return Number($.EKEventStore.authorizationStatusForEntityType(type));
}

// Lets macOS deliver callbacks until done() is true, for at most this many seconds.
function wait(done, limit) {
	const until = $.NSDate.dateWithTimeIntervalSinceNow(limit);
	while (!done() && $.NSDate.date.compare(until) < 0) {
		$.NSRunLoop.currentRunLoop.runModeBeforeDate(
			$.NSDefaultRunLoopMode,
			$.NSDate.dateWithTimeIntervalSinceNow(0.1),
		);
	}
}

// Runs fn, and gives fallback if it throws. For properties that are not part of the documented API.
function safe(fn, fallback) {
	try {
		const v = fn();
		return v === undefined ? fallback : v;
	} catch (e) {
		return fallback;
	}
}

function eventInfo(ev) {
	const attendees = list(ev.attendees).map((a) => ({
		name: str(a.name),
		me: !!a.currentUser,
		status: Number(a.participantStatus),
	}));
	return {
		id: str(ev.eventIdentifier),
		title: str(ev.title),
		start: seconds(ev.startDate),
		end: seconds(ev.endDate),
		allDay: !!ev.allDay,
		location: str(ev.location),
		notes: str(ev.notes),
		url: ev.URL ? str(ev.URL.absoluteString) : null,
		// The Video Call field of the Calendar app. Not part of the documented API.
		conferenceUrl: safe(() => (ev.conferenceURL ? str(ev.conferenceURL.absoluteString) : null), null),
		canceled: Number(ev.status) === 3,
		declined: attendees.some((a) => a.me && a.status === 3),
		recurring: !!ev.hasRecurrenceRules,
		organizer: ev.organizer ? str(ev.organizer.name) : null,
		attendees: attendees.filter((a) => !a.me).map((a) => a.name).filter(Boolean),
		calendar: calendarInfo(ev.calendar),
	};
}

// The due date of a reminder: seconds, and whether it has a time of day.
function dueInfo(rem) {
	const comps = rem.dueDateComponents;
	if (!comps) return null;
	const calendar = comps.calendar ? comps.calendar : $.NSCalendar.currentCalendar;
	const date = calendar.dateFromComponents(comps);
	if (!date) return null;
	// A part that is not set reads as a very large number.
	const hour = Number(comps.hour);
	return { due: seconds(date), hasTime: hour >= 0 && hour < 24 };
}

function reminderInfo(rem) {
	const due = dueInfo(rem);
	if (!due) return null;
	return {
		id: str(rem.calendarItemIdentifier),
		title: str(rem.title),
		due: due.due,
		hasTime: due.hasTime,
		completed: !!rem.completed,
		completedAt: rem.completionDate ? seconds(rem.completionDate) : null,
		list: calendarInfo(rem.calendar),
	};
}

// Reminders come through a callback, so wait for it.
function fetchReminders(store, predicate) {
	let found = null;
	store.fetchRemindersMatchingPredicateCompletion(predicate, (array) => { found = array; });
	wait(() => found !== null, 60);
	return found ? list(found) : [];
}

function remindersBetween(store, argv) {
	const start = $.NSDate.dateWithTimeIntervalSince1970(Number(argv[1]));
	const end = $.NSDate.dateWithTimeIntervalSince1970(Number(argv[2]));
	const overdue = argv[3] === '1';
	const completed = argv[4] === '1';
	// With no start date, everything due before the end comes back, overdue ones too.
	const open = store.predicateForIncompleteRemindersWithDueDateStartingEndingCalendars(
		overdue ? $() : start, end, $());
	const found = fetchReminders(store, open);
	if (completed) {
		const done = store.predicateForCompletedRemindersWithCompletionDateStartingEndingCalendars(
			start, end, $());
		found.push(...fetchReminders(store, done));
	}
	return found.map(reminderInfo).filter((r) => r !== null);
}

// Adds one reminder. input: { title, notes, url, listId, due: { year, month, day, hour?, minute? } }
function createReminder(store, input) {
	const reminder = $.EKReminder.reminderWithEventStore(store);
	reminder.title = input.title;
	if (input.notes) reminder.notes = input.notes;
	if (input.url) reminder.URL = $.NSURL.URLWithString(input.url);
	// An unknown id can give an empty object that still counts as true, so ask it for its id.
	const chosen = input.listId ? store.calendarWithIdentifier(input.listId) : null;
	const found = chosen && str(chosen.calendarIdentifier) ? chosen : null;
	reminder.calendar = found ? found : store.defaultCalendarForNewReminders;
	if (input.due) {
		const parts = $.NSDateComponents.alloc.init;
		parts.year = input.due.year;
		parts.month = input.due.month;
		parts.day = input.due.day;
		if (input.due.hour !== undefined) {
			parts.hour = input.due.hour;
			parts.minute = input.due.minute || 0;
		}
		reminder.dueDateComponents = parts;
	}
	const error = Ref();
	if (!store.saveReminderCommitError(reminder, true, error)) {
		let message = 'Could not save the reminder.';
		try { message = str(error[0].localizedDescription) || message; } catch (e) {}
		return JSON.stringify({ error: 'save', message });
	}
	return JSON.stringify({ created: true, id: str(reminder.calendarItemIdentifier), list: str(reminder.calendar.title) });
}

function run(argv) {
	// Only reports the answer macOS already has, and never shows the dialog.
	if (argv[0] === 'reminders-status') {
		return JSON.stringify({ status: Number($.EKEventStore.authorizationStatusForEntityType($.EKEntityTypeReminder)) });
	}
	const store = $.EKEventStore.alloc.init;
	const kind = ['reminders', 'reminder-lists', 'reminders-access', 'create-reminder'].includes(argv[0])
		? 'reminders'
		: 'events';
	const status = access(store, kind);
	if (status !== 3) return JSON.stringify({ error: 'access', status });

	if (argv[0] === 'reminders-access') return JSON.stringify({ granted: true });
	if (argv[0] === 'create-reminder') return createReminder(store, JSON.parse(argv[1]));
	if (argv[0] === 'calendars') {
		const calendars = list(store.calendarsForEntityType($.EKEntityTypeEvent));
		return JSON.stringify({ calendars: calendars.map(calendarInfo) });
	}
	if (argv[0] === 'reminder-lists') {
		const lists = list(store.calendarsForEntityType($.EKEntityTypeReminder));
		return JSON.stringify({ calendars: lists.map(calendarInfo) });
	}
	if (argv[0] === 'reminders') {
		return JSON.stringify({ reminders: remindersBetween(store, argv) });
	}

	const start = $.NSDate.dateWithTimeIntervalSince1970(Number(argv[1]));
	const end = $.NSDate.dateWithTimeIntervalSince1970(Number(argv[2]));
	const predicate = store.predicateForEventsWithStartDateEndDateCalendars(start, end, $());
	return JSON.stringify({ events: list(store.eventsMatchingPredicate(predicate)).map(eventInfo) });
}
`;
