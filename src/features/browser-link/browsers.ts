// The browsers a link can be taken from. Safari and the Chrome family have
// their own scripting; Firefox has none for tabs, so it is not offered.

export type BrowserId = 'safari' | 'chrome' | 'arc' | 'brave';

export interface Browser {
	/** The name of the app, as AppleScript knows it. */
	app: string;
	label: string;
	/** What the browser calls the tab that is showing in its front window. */
	tab: 'currentTab' | 'activeTab';
}

export const BROWSERS: Record<BrowserId, Browser> = {
	safari: { app: 'Safari', label: 'Safari', tab: 'currentTab' },
	chrome: { app: 'Google Chrome', label: 'Google Chrome', tab: 'activeTab' },
	arc: { app: 'Arc', label: 'Arc', tab: 'activeTab' },
	brave: { app: 'Brave Browser', label: 'Brave', tab: 'activeTab' },
};

export const DEFAULT_BROWSER: BrowserId = 'safari';

/** The browser a saved setting names, or Safari if it names none. */
export function browserFor(value: unknown): Browser {
	return typeof value === 'string' && Object.prototype.hasOwnProperty.call(BROWSERS, value)
		? BROWSERS[value as BrowserId]
		: BROWSERS[DEFAULT_BROWSER];
}

/** For the settings dropdown: id to label. */
export function browserOptions(): Record<string, string> {
	return Object.fromEntries(Object.entries(BROWSERS).map(([id, browser]) => [id, browser.label]));
}
