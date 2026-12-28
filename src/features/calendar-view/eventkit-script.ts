/**
 * JavaScript for Automation, run with `osascript -l JavaScript`. It reads
 * events through EventKit, which expands recurring events and knows which
 * invitations were declined. It only reads, and prints one line of JSON.
 *
 * Arguments: "events" <start seconds> <end seconds>, or "calendars".
 * The first run asks macOS for calendar access, which shows a dialog.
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
function access(store) {
	let status = Number($.EKEventStore.authorizationStatusForEntityType($.EKEntityTypeEvent));
	if (status !== 0) return status;

	let answered = false;
	const done = () => { answered = true; };
	if (typeof store.requestFullAccessToEventsWithCompletion === 'function') {
		store.requestFullAccessToEventsWithCompletion(done);
	} else {
		store.requestAccessToEntityTypeCompletion($.EKEntityTypeEvent, done);
	}
	const until = $.NSDate.dateWithTimeIntervalSinceNow(120);
	while (!answered && $.NSDate.date.compare(until) < 0) {
		$.NSRunLoop.currentRunLoop.runModeBeforeDate(
			$.NSDefaultRunLoopMode,
			$.NSDate.dateWithTimeIntervalSinceNow(0.1),
		);
	}
	return Number($.EKEventStore.authorizationStatusForEntityType($.EKEntityTypeEvent));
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

function run(argv) {
	const store = $.EKEventStore.alloc.init;
	const status = access(store);
	if (status !== 3) return JSON.stringify({ error: 'access', status });

	if (argv[0] === 'calendars') {
		const calendars = list(store.calendarsForEntityType($.EKEntityTypeEvent));
		return JSON.stringify({ calendars: calendars.map(calendarInfo) });
	}

	const start = $.NSDate.dateWithTimeIntervalSince1970(Number(argv[1]));
	const end = $.NSDate.dateWithTimeIntervalSince1970(Number(argv[2]));
	const predicate = store.predicateForEventsWithStartDateEndDateCalendars(start, end, $());
	return JSON.stringify({ events: list(store.eventsMatchingPredicate(predicate)).map(eventInfo) });
}
`;
