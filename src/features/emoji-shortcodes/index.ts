import { defineFeature, Feature } from '../../core/feature';
import { EmojiSuggest } from './suggest';
import { EMOJI_MARKER } from './trigger';

interface EmojiSettings {
	/** Emoji characters, most recently used first. */
	recent: string[];
}

class EmojiShortcodesFeature extends Feature<EmojiSettings> {
	onload() {
		this.addEditorSuggest(
			'emoji-shortcodes',
			new EmojiSuggest(
				this.app,
				() => this.settings.recent,
				(recent) => {
					this.settings.recent = recent;
					void this.ctx.saveSettings();
				},
			),
		);
	}
}

export const emojiShortcodesFeature = defineFeature<EmojiSettings>({
	id: 'emoji-shortcodes',
	category: 'Writing',
	name: 'Emoji shortcodes',
	description:
		'Type a colon and two letters, such as :smi, to pick an emoji. Recently used emoji come first.',
	trigger: () => EMOJI_MARKER,
	defaultSettings: { recent: [] },
	create: (ctx) => new EmojiShortcodesFeature(ctx),
});
