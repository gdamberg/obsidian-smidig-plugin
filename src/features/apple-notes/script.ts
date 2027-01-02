/**
 * JavaScript for Automation, run with `osascript -l JavaScript`. It talks to
 * the Notes app. It prints one line of JSON.
 *
 * Arguments: "folders", "open" <note id>, or "create" (the note is read from
 * standard input as JSON: { html, folderId }).
 * The first run asks macOS to let Obsidian control Notes, which shows a dialog.
 */
export const NOTES_SCRIPT = String.raw`
ObjC.import('Foundation');

function readInput() {
	const data = $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
	return JSON.parse(ObjC.unwrap($.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding)));
}

function folderInfo(folder) {
	let account = '';
	try { account = folder.container().name(); } catch (e) {}
	return { id: folder.id(), name: folder.name(), account: account };
}

function create(Notes, input) {
	const folder = input.folderId
		? Notes.folders.byId(input.folderId)
		: Notes.defaultAccount().defaultFolder();
	const note = Notes.Note({ body: input.html });
	folder.notes.push(note);
	const result = { created: true, id: note.id(), folder: folder.name() };
	// The note exists now. If it can't be brought forward, that is not a failure to create it.
	try {
		Notes.activate();
		Notes.show(note);
	} catch (e) {}
	return result;
}

function run(argv) {
	try {
		const Notes = Application('Notes');
		if (argv[0] === 'folders') {
			return JSON.stringify({ folders: Notes.folders().map(folderInfo) });
		}
		if (argv[0] === 'open') {
			const note = Notes.notes.byId(argv[1]);
			Notes.activate();
			Notes.show(note);
			return JSON.stringify({ opened: true });
		}
		if (argv[0] === 'create') return JSON.stringify(create(Notes, readInput()));
		return JSON.stringify({ error: 'failed', message: 'Unknown mode.' });
	} catch (e) {
		// -1743: macOS says Obsidian may not control Notes.
		if (e && e.errorNumber === -1743) return JSON.stringify({ error: 'access' });
		return JSON.stringify({ error: 'failed', message: String(e && e.message ? e.message : e) });
	}
}
`;
