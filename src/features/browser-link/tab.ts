import { runOsascript } from '../../core/osascript';
import type { Browser } from './browsers';
import { BROWSER_SCRIPT } from './script';

export type TabResult =
	| { ok: true; title: string; url: string }
	| { ok: false; reason: 'not-installed' | 'not-running' | 'no-window' | 'access' | 'failed'; detail?: string };

/** The title and address of the tab showing in the front window of a browser. */
export async function readFrontTab(browser: Browser): Promise<TabResult> {
	try {
		const out = await runOsascript(BROWSER_SCRIPT, [browser.app, browser.tab]);
		const raw = JSON.parse(out) as { error?: string; message?: string; title?: string; url?: string };
		if (
			raw.error === 'not-installed' ||
			raw.error === 'not-running' ||
			raw.error === 'no-window' ||
			raw.error === 'access'
		) {
			return { ok: false, reason: raw.error };
		}
		if (raw.error) return { ok: false, reason: 'failed', detail: raw.message };
		return { ok: true, title: raw.title ?? '', url: raw.url ?? '' };
	} catch (error) {
		console.error('Smidig: could not read the browser tab', error);
		return { ok: false, reason: 'failed', detail: error instanceof Error ? error.message : String(error) };
	}
}
