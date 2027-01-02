import { App, getAllTags, TFile } from 'obsidian';

const IMAGE = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif']);

/** The tags of a note, once each, in the note's order, without the `#`. */
export function tagsOf(app: App, file: TFile): string[] {
	const cache = app.metadataCache.getFileCache(file);
	if (!cache) return [];
	const seen = new Set<string>();
	const tags: string[] = [];
	for (const tag of getAllTags(cache) ?? []) {
		const name = tag.replace(/^#/, '');
		if (seen.has(name.toLowerCase())) continue;
		seen.add(name.toLowerCase());
		tags.push(name);
	}
	return tags;
}

/** True if the note has an open task: a plain space inside the brackets. */
export function hasOpenTask(app: App, file: TFile): boolean {
	const items = app.metadataCache.getFileCache(file)?.listItems;
	return items?.some((item) => item.task === ' ') ?? false;
}

/** The files a note embeds or links to, resolved, in the order they appear. */
function attachmentsOf(app: App, file: TFile, embedsOnly = false): TFile[] {
	const cache = app.metadataCache.getFileCache(file);
	if (!cache) return [];
	const links = [
		...(cache.embeds ?? []),
		...(embedsOnly ? [] : (cache.links ?? [])),
	];
	links.sort((a, b) => a.position.start.offset - b.position.start.offset);
	const files: TFile[] = [];
	for (const link of links) {
		// Remote images are never used.
		if (/^[a-z][a-z0-9+.-]*:/i.test(link.link)) continue;
		const path = link.link.split('#')[0] ?? '';
		const target = app.metadataCache.getFirstLinkpathDest(path, file.path);
		if (target && target.extension !== 'md') files.push(target);
	}
	return files;
}

/** The first embedded image, for the thumbnail. */
export function thumbnailOf(app: App, file: TFile): TFile | null {
	return (
		attachmentsOf(app, file, true).find((f) => IMAGE.has(f.extension.toLowerCase())) ??
		null
	);
}

/**
 * True if the note embeds or links to a file that isn't a note. Images only
 * count with `includeImages`, for when they get an icon, not a thumbnail.
 */
export function hasAttachment(app: App, file: TFile, includeImages = false): boolean {
	return attachmentsOf(app, file).some(
		(f) => includeImages || !IMAGE.has(f.extension.toLowerCase()),
	);
}
