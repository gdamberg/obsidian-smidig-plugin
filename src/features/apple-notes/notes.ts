import { runOsascript } from '../../core/osascript';
import { NOTES_SCRIPT } from './script';

export interface NoteFolder {
	id: string;
	name: string;
	/** The account it belongs to, such as iCloud. */
	account: string;
}

export type Failure = { ok: false; reason: 'access' | 'failed'; detail?: string };

interface Raw {
	error?: string;
	message?: string;
	folders?: NoteFolder[];
	id?: string;
	folder?: string;
}

async function run(args: string[], stdin?: string): Promise<Raw | Failure> {
	try {
		const out = await runOsascript(NOTES_SCRIPT, args, { stdin });
		const raw = JSON.parse(out) as Raw;
		if (raw.error === 'access') return { ok: false, reason: 'access' };
		if (raw.error) return { ok: false, reason: 'failed', detail: raw.message };
		return raw;
	} catch (error) {
		console.error('Smidig: could not talk to Notes', error);
		return { ok: false, reason: 'failed', detail: error instanceof Error ? error.message : String(error) };
	}
}

const failed = (r: Raw | Failure): r is Failure => 'ok' in r && r.ok === false;

/** Every folder in Notes, as "account / folder". Asks macOS for permission the first time. */
export async function readFolders(): Promise<{ ok: true; folders: NoteFolder[] } | Failure> {
	const raw = await run(['folders']);
	if (failed(raw)) return raw;
	const folders = [...(raw.folders ?? [])];
	folders.sort((a, b) => `${a.account} ${a.name}`.localeCompare(`${b.account} ${b.name}`));
	return { ok: true, folders };
}

export interface NewNote {
	/** HTML of the whole note, starting with its title as an h1. */
	html: string;
	/** A folder id, or empty for the default folder. */
	folderId: string;
}

export type CreateResult =
	| { ok: true; id: string; folder: string }
	| Failure;

/** Creates the note, brings Notes to the front and shows the note. */
export async function createNote(note: NewNote): Promise<CreateResult> {
	const raw = await run(
		['create'],
		JSON.stringify({
			html: note.html,
			folderId: note.folderId,
		}),
	);
	if (failed(raw)) return raw;
	return { ok: true, id: raw.id ?? '', folder: raw.folder ?? '' };
}

/** Brings Notes to the front with the note shown. */
export async function openNote(id: string): Promise<{ ok: true } | Failure> {
	const raw = await run(['open', id]);
	return failed(raw) ? raw : { ok: true };
}

export function accessMessage(): string {
	return 'Obsidian is not allowed to control Notes. Allow it in System Settings → Privacy & Security → Automation.';
}
