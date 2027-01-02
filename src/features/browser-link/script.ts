/**
 * JavaScript for Automation, run with `osascript -l JavaScript`. It reads the
 * title and address of the tab that is showing in the front window of a
 * browser, and prints one line of JSON. It changes nothing, and it never
 * starts a browser that isn't already running.
 *
 * Arguments: the app name, and what the browser calls its front tab
 * ("currentTab" for Safari, "activeTab" for the Chrome family).
 * The first run for a browser asks macOS to let Obsidian control it.
 */
export const BROWSER_SCRIPT = String.raw`
function run(argv) {
	try {
		const app = Application(argv[0]);
		// Asking a browser that isn't open would start it.
		if (!app.running()) return JSON.stringify({ error: 'not-running' });
		const windows = app.windows();
		if (windows.length === 0) return JSON.stringify({ error: 'no-window' });
		const tab = windows[0][argv[1]]();
		return JSON.stringify({ title: tab.name() || '', url: tab.url() || '' });
	} catch (e) {
		// -1743: macOS says Obsidian may not control this app.
		if (e && e.errorNumber === -1743) return JSON.stringify({ error: 'access' });
		// The app isn't on this Mac.
		if (e && /can't be found/i.test(String(e.message))) return JSON.stringify({ error: 'not-installed' });
		return JSON.stringify({ error: 'failed', message: String(e && e.message ? e.message : e) });
	}
}
`;
