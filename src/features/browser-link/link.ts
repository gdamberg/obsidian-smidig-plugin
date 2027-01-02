// The Markdown for a link to a web page. Pure, so it is tested without a browser.

/** A page title on one line, with the brackets escaped so they can't end the link text early. */
export function tidyTitle(title: string): string {
	return title
		.replace(/\s+/g, ' ')
		.trim()
		.replace(/([\\[\]])/g, '\\$1');
}

/** An address that can sit inside the parentheses of a Markdown link. */
export function tidyUrl(url: string): string {
	return url.trim().replace(/\s/g, (c) => encodeURIComponent(c)).replace(/\(/g, '%28').replace(/\)/g, '%29');
}

/**
 * `[text](url)`. The text is the selected text if there is any, otherwise the
 * page title, and the address itself if the page has no title.
 */
export function markdownLink(title: string, url: string, selected = ''): string {
	const address = tidyUrl(url);
	const text = selected !== '' ? selected : tidyTitle(title) || address;
	return `[${text}](${address})`;
}
