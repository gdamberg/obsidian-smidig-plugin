import { App, normalizePath, Notice } from 'obsidian';
import { DEFAULT_TEMPLATE } from './entry';

/** The note's text without its properties block. */
function withoutFrontmatter(text: string): string {
	return text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
}

/**
 * The entry template: the text of the note at `path`, or the built-in one if
 * no note is chosen, it is missing or it is empty.
 */
export async function loadTemplate(app: App, path: string): Promise<string> {
	if (!path.trim()) return DEFAULT_TEMPLATE;

	const file = app.vault.getFileByPath(normalizePath(path));
	if (!file) {
		new Notice(`The event template "${path}" was not found. Using the default.`);
		return DEFAULT_TEMPLATE;
	}
	const text = withoutFrontmatter(await app.vault.cachedRead(file)).trim();
	return text || DEFAULT_TEMPLATE;
}
