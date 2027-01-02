import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CalendarEvent } from '../../core/eventkit/eventkit';
import { findMeetingLink } from './meeting-link';

function event(overrides: Partial<CalendarEvent>): CalendarEvent {
	return {
		id: '1',
		title: 'Sync',
		start: 0,
		end: 0,
		allDay: false,
		location: null,
		notes: null,
		url: null,
		conferenceUrl: null,
		canceled: false,
		declined: false,
		recurring: false,
		organizer: null,
		attendees: [],
		calendar: { id: 'c', title: 'Work', color: null },
		...overrides,
	};
}

describe('findMeetingLink', () => {
	it('finds nothing in an ordinary event', () => {
		assert.equal(findMeetingLink(event({ location: 'Room 4' })), null);
	});

	it('knows Google Meet, Zoom, Teams and Webex', () => {
		const label = (url: string) => findMeetingLink(event({ location: url }))?.label;
		assert.equal(label('https://meet.google.com/abc-defg-hij'), 'Join Google Meet');
		assert.equal(label('https://us02web.zoom.us/j/123'), 'Join Zoom meeting');
		assert.equal(label('https://teams.microsoft.com/l/meetup-join/x'), 'Join Microsoft Teams meeting');
		assert.equal(label('https://acme.webex.com/meet/x'), 'Join Webex meeting');
	});

	it('looks in the URL, the location, the notes and the video call field', () => {
		const url = 'https://meet.google.com/abc-defg-hij';
		assert.equal(findMeetingLink(event({ url }))?.url, url);
		assert.equal(findMeetingLink(event({ location: url }))?.url, url);
		assert.equal(findMeetingLink(event({ notes: `Join at ${url} please` }))?.url, url);
		assert.equal(findMeetingLink(event({ conferenceUrl: url }))?.url, url);
	});

	it('cuts a link at a closing bracket in the text around it', () => {
		const link = findMeetingLink(event({ notes: '(https://meet.google.com/abc-defg-hij)' }));
		assert.equal(link?.url, 'https://meet.google.com/abc-defg-hij');
	});

	it('offers any other video call field as a generic link', () => {
		assert.deepEqual(
			findMeetingLink(event({ conferenceUrl: 'https://call.example.com/room' })),
			{ url: 'https://call.example.com/room', label: 'Join video call' },
		);
	});
});
