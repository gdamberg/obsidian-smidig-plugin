import type { CalendarEvent } from '../../core/eventkit/eventkit';

export interface MeetingLink {
	url: string;
	/** For the row: "Join Google Meet". */
	label: string;
}

const SERVICES: { label: string; pattern: RegExp }[] = [
	{ label: 'Join Google Meet', pattern: /https:\/\/meet\.google\.com\/[^\s<>"')]+/i },
	{ label: 'Join Zoom meeting', pattern: /https:\/\/[\w.-]*zoom\.us\/[^\s<>"')]+/i },
	{
		label: 'Join Microsoft Teams meeting',
		pattern: /https:\/\/teams\.(?:microsoft|live)\.com\/[^\s<>"')]+/i,
	},
	{ label: 'Join Webex meeting', pattern: /https:\/\/[\w.-]*webex\.com\/[^\s<>"')]+/i },
];

/** The first video-call link in the event's link, location or notes. */
export function findMeetingLink(event: CalendarEvent): MeetingLink | null {
	const text = [event.conferenceUrl, event.url, event.location, event.notes]
		.filter(Boolean)
		.join('\n');
	for (const { label, pattern } of SERVICES) {
		const url = pattern.exec(text)?.[0];
		if (url) return { url, label };
	}
	// A link in the Calendar app's Video Call field that is not one of the known services.
	if (event.conferenceUrl) return { url: event.conferenceUrl, label: 'Join video call' };
	return null;
}
