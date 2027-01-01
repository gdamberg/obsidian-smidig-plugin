import {
	Editor,
	EditorPosition,
	EditorSuggest,
	EditorSuggestContext,
	EditorSuggestTriggerInfo,
	TFile,
} from 'obsidian';
import { canTriggerAt } from './context';
import { findTrigger, TriggerSpec } from './trigger';

export interface InsertText {
	text: string;
	/** Offset inside `text` for the cursor. */
	cursor?: number;
}

/**
 * Base for "type a trigger, pick a suggestion, it replaces the text" features.
 * It decides when to show (trigger shape and place in the note) and does the
 * replacing. A subclass says what the suggestions are.
 *
 * Multi-line replacements are inserted as they are: lines after the first get
 * no list indent or quote prefix.
 */
export abstract class TriggerSuggest<T> extends EditorSuggest<T> {
	protected abstract readonly spec: TriggerSpec;

	/** Suggestions for the text typed after the marker, best first. */
	protected abstract search(query: string): T[];

	/**
	 * The text that replaces the marker and query. Return `{ text, cursor }` to
	 * put the cursor at that offset inside the text; otherwise it goes after it.
	 */
	protected abstract replacement(item: T): string | InsertText;

	/**
	 * Whether the typed text can be a valid input. Checked before the note-wide
	 * scan, so a feature can close the popup as soon as the text stops fitting.
	 */
	protected accepts(_query: string): boolean {
		return true;
	}

	/** Called after an item replaced the text. */
	protected onChosen(_item: T): void {}

	onTrigger(
		cursor: EditorPosition,
		editor: Editor,
		_file: TFile | null,
	): EditorSuggestTriggerInfo | null {
		// Cheap check first: the note-wide scan only runs on a real candidate.
		const before = editor.getLine(cursor.line).slice(0, cursor.ch);
		const found = findTrigger(before, this.spec);
		if (!found || !this.accepts(found.query)) return null;

		const lines = editor.getValue().split('\n');
		if (!canTriggerAt(lines, cursor.line, cursor.ch)) return null;

		return {
			start: { line: cursor.line, ch: found.start },
			end: cursor,
			query: found.query,
		};
	}

	getSuggestions(context: EditorSuggestContext): T[] {
		return this.search(context.query);
	}

	selectSuggestion(item: T): void {
		const context = this.context;
		if (!context) return;
		const result = this.replacement(item);
		const { text, cursor } =
			typeof result === 'string' ? { text: result, cursor: undefined } : result;
		const { editor, start, end } = context;
		editor.replaceRange(text, start, end);
		const offset = editor.posToOffset(start) + (cursor ?? text.length);
		editor.setCursor(editor.offsetToPos(offset));
		this.onChosen(item);
	}
}
