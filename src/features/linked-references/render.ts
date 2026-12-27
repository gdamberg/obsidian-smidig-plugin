import { App, Component, Keymap, MarkdownRenderer, TFile } from 'obsidian';
import type { SourceReferences } from './references';

export const CLS = 'smidig-linked-references';

/** Key in the collapsed set for the whole block. Notes use their path. */
export const ALL = '';

function open(app: App, source: TFile, evt: MouseEvent): void {
	void app.workspace.getLeaf(Keymap.isModEvent(evt)).openFile(source);
}

/** A collapsible section. Starts open unless its key is in `collapsed`. */
function section(
	parent: HTMLElement,
	cls: string,
	key: string,
	collapsed: Set<string>,
): { details: HTMLDetailsElement; summary: HTMLElement } {
	const details = parent.createEl('details', { cls });
	details.open = !collapsed.has(key);
	details.addEventListener('toggle', () => {
		if (details.open) collapsed.delete(key);
		else collapsed.add(key);
	});
	return { details, summary: details.createEl('summary') };
}

/**
 * Builds the "Linked references" block. Rendered Markdown is owned by
 * `owner`, so unload it when the block is thrown away. `collapsed` is
 * updated as the user opens and closes sections.
 */
export function renderReferences(
	app: App,
	owner: Component,
	refs: SourceReferences[],
	collapsed: Set<string>,
): HTMLElement {
	const count = refs.reduce((n, r) => n + r.blocks.length, 0);
	const root = section(createDiv(), CLS, ALL, collapsed);
	root.summary.addClass(`${CLS}-title`);
	root.summary.setText(`Linked references (${count})`);

	for (const { source, blocks } of refs) {
		const file = section(root.details, `${CLS}-file`, source.path, collapsed);
		file.summary.addClass(`${CLS}-name`);
		const link = file.summary.createEl('a', {
			cls: 'internal-link',
			text: source.basename,
		});
		link.onClickEvent((evt) => {
			evt.preventDefault();
			open(app, source, evt);
		});

		for (const block of blocks) {
			const el = file.details.createDiv({ cls: `${CLS}-block` });
			void MarkdownRenderer.render(app, block.text, el, source.path, owner);
		}
	}
	return root.details;
}
