import { App } from 'obsidian';
import { InsertText, TriggerSuggest } from '../../core/trigger/trigger-suggest';
import type { TriggerSpec } from '../../core/trigger/trigger';
import { resolveMarker } from '../../core/trigger/marker';
import { expand } from './expand';
import { KEYWORD_CHARS, searchSnippets, Snippet, validSnippets } from './snippets';

export const DEFAULT_TRIGGER = ';;';

export interface TextOptions {
	trigger: string;
	dateFormat: string;
	timeFormat: string;
	snippets: Snippet[];
}

export class TextSuggest extends TriggerSuggest<Snippet> {
	constructor(
		app: App,
		private readonly options: () => TextOptions,
	) {
		super(app);
	}

	protected get spec(): TriggerSpec {
		return {
			marker: resolveMarker(this.options().trigger, DEFAULT_TRIGGER),
			queryChars: KEYWORD_CHARS,
			minChars: 0,
			maxLength: 40,
		};
	}

	protected override accepts(query: string): boolean {
		return this.search(query).length > 0;
	}

	protected search(query: string): Snippet[] {
		return searchSnippets(validSnippets(this.options().snippets), query);
	}

	renderSuggestion(item: Snippet, el: HTMLElement): void {
		el.addClass('smidig-text-suggestion');
		el.createSpan({ cls: 'smidig-text-keyword', text: item.keyword });
		const [first = '', ...more] = item.text.split('\n');
		el.createSpan({
			cls: 'smidig-text-preview',
			text: more.length ? `${first} …` : first,
		});
	}

	protected replacement(item: Snippet): InsertText {
		const { dateFormat, timeFormat } = this.options();
		const { text, cursor } = expand(item.text, {
			now: new Date(),
			title: this.app.workspace.getActiveFile()?.basename ?? '',
			dateFormat,
			timeFormat,
		});
		return { text, cursor: cursor ?? text.length };
	}
}
