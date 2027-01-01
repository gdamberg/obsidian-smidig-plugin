import { App } from 'obsidian';
import { TriggerSuggest } from '../../core/trigger/trigger-suggest';
import type { TriggerSpec } from '../../core/trigger/trigger';
import { formatDate } from './format';
import { resolveMarker } from '../../core/trigger/marker';
import { resolveDate } from './parse';

export const DEFAULT_TRIGGER = '@';

export interface DateItem {
	/** What the user typed, trimmed. */
	phrase: string;
	date: Date;
}

export interface DateOptions {
	trigger: string;
	format: string;
}

export class DateSuggest extends TriggerSuggest<DateItem> {
	constructor(
		app: App,
		private readonly options: () => DateOptions,
	) {
		super(app);
	}

	protected get spec(): TriggerSpec {
		return {
			marker: resolveMarker(this.options().trigger, DEFAULT_TRIGGER),
			queryChars: "A-Za-z0-9 '\\-/.",
			minChars: 2,
			allowSpaces: true,
			maxLength: 30,
		};
	}

	protected override accepts(query: string): boolean {
		// A trailing space ends the phrase: close, so Enter inserts a newline.
		return !query.endsWith(' ') && resolveDate(query) !== null;
	}

	protected search(query: string): DateItem[] {
		const date = resolveDate(query);
		return date ? [{ phrase: query.trim(), date }] : [];
	}

	renderSuggestion(item: DateItem, el: HTMLElement): void {
		el.addClass('smidig-date-suggestion');
		el.createSpan({
			cls: 'smidig-date-text',
			text: formatDate(item.date, this.options().format),
		});
		el.createSpan({
			cls: 'smidig-date-phrase',
			text: `${item.phrase} · ${formatDate(item.date, 'ddd')}`,
		});
	}

	protected replacement(item: DateItem): string {
		return formatDate(item.date, this.options().format);
	}
}
