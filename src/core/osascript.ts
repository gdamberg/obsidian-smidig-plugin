import { Platform } from 'obsidian';

export interface OsascriptOptions {
	/** Text written to the script's standard input, for data too big for arguments. */
	stdin?: string;
	/** How long to wait. Long enough by default to answer a macOS permission dialog. */
	timeoutMs?: number;
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Runs a JavaScript for Automation script with `osascript` and gives what it
 * printed. One script runs at a time, for all features, so a macOS permission
 * dialog is only ever asked once. `child_process` is loaded here, not at the
 * top of the file, so a phone, where it doesn't exist, can still load the
 * plugin.
 */
export function runOsascript(
	script: string,
	args: string[],
	options: OsascriptOptions = {},
): Promise<string> {
	const next = queue.then(() => runNow(script, args, options));
	queue = next.catch(() => undefined);
	return next;
}

function runNow(script: string, args: string[], options: OsascriptOptions): Promise<string> {
	if (!Platform.isDesktop) {
		return Promise.reject(new Error('Not available on mobile.'));
	}
	// `import()` is left as is by the bundler and can't find Node modules in Obsidian.
	const { execFile } = require('child_process') as typeof import('child_process');
	return new Promise((resolve, reject) => {
		const child = execFile(
			'osascript',
			['-l', 'JavaScript', '-e', script, ...args],
			{ timeout: options.timeoutMs ?? 130_000, maxBuffer: 16 * 1024 * 1024 },
			(error, stdout, stderr) => {
				if (error) return reject(new Error(stderr.trim() || error.message));
				resolve(stdout);
			},
		);
		if (options.stdin !== undefined) {
			// If the script ends before it reads everything, the write fails. The real
			// error is reported by the callback above, so this one is only swallowed.
			child.stdin?.on('error', () => undefined);
			child.stdin?.end(options.stdin);
		}
	});
}
