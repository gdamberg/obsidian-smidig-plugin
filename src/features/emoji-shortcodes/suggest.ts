import { App } from 'obsidian';
import { gemoji } from 'gemoji';
import { TriggerSuggest } from '../../core/trigger/trigger-suggest';
import type { TriggerSpec } from '../../core/trigger/trigger';
import { addRecent, EmojiMatch, searchEmoji } from './search';

export class EmojiSuggest extends TriggerSuggest<EmojiMatch> {
	protected readonly spec: TriggerSpec = {
		marker: ':',
		queryChars: 'A-Za-z0-9_+\\-',
		minChars: 2,
	};

	constructor(
		app: App,
		private readonly getRecent: () => string[],
		private readonly setRecent: (recent: string[]) => void,
	) {
		super(app);
	}

	protected search(query: string): EmojiMatch[] {
		return searchEmoji(gemoji, query, this.getRecent());
	}

	renderSuggestion(item: EmojiMatch, el: HTMLElement): void {
		el.addClass('smidig-emoji-suggestion');
		el.createSpan({ cls: 'smidig-emoji-char', text: item.emoji });
		el.createSpan({ cls: 'smidig-emoji-name', text: `:${item.name}:` });
	}

	protected replacement(item: EmojiMatch): string {
		return item.emoji;
	}

	protected override onChosen(item: EmojiMatch): void {
		this.setRecent(addRecent(this.getRecent(), item.emoji));
	}
}
