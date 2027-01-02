// Generates a vault of fake notes, to try the plugin on a big vault.
//
//   npm run gen:vault -- <folder> [count] [--seed=N]
//
// The folder must be new or empty, or a vault this script made before (it has
// a marker file, and is then cleared and made again). It can't be inside this
// repo. Open the folder in Obsidian as a vault, and trust the plugin when asked.
//
// The same count and seed always give the same notes, so a measurement can be
// repeated. Each note has a random modified time within the last two years.
import {
	existsSync,
	lstatSync,
	mkdirSync,
	readdirSync,
	rmSync,
	symlinkSync,
	utimesSync,
	writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const MARKER = '.smidig-generated-vault';
const repo = resolve(import.meta.dirname, '..');

const args = process.argv.slice(2);
const seedArg = args.find((a) => a.startsWith('--seed='));
const [folderArg, countArg] = args.filter((a) => !a.startsWith('--'));
const count = Number(countArg ?? 5000);
const seed = Number(seedArg?.slice('--seed='.length) ?? 1);

if (!folderArg || !Number.isInteger(count) || count < 100 || !Number.isFinite(seed)) {
	console.error('Usage: npm run gen:vault -- <folder> [count, at least 100] [--seed=N]');
	process.exit(1);
}

const vault = resolve(folderArg);
const inside = relative(repo, vault);
if (inside === '' || (!inside.startsWith('..') && !inside.startsWith('/'))) {
	console.error('The vault can\'t be inside this repo. Pick a folder somewhere else.');
	process.exit(1);
}
if (existsSync(vault) && readdirSync(vault).length > 0) {
	if (!existsSync(join(vault, MARKER))) {
		console.error(`${vault} is not empty and was not made by this script. Pick another folder.`);
		process.exit(1);
	}
	rmSync(vault, { recursive: true, force: true });
}

// A small seeded random generator, so the output is repeatable.
let state = seed >>> 0;
function random() {
	state = (state + 0x6d2b79f5) >>> 0;
	let t = state;
	t = Math.imul(t ^ (t >>> 15), t | 1);
	t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (list) => list[Math.floor(random() * list.length)];
const chance = (p) => random() < p;
const between = (min, max) => min + Math.floor(random() * (max - min + 1));

const WORDS = (
	'plan review budget meeting idea draft notes research design launch team customer report ' +
	'summary roadmap goal task update risk decision feedback metric release sprint backlog ' +
	'strategy market product interview travel recipe garden book reading health training ' +
	'finance tax home project area archive learning writing system process template checklist'
).split(' ');
const ADJECTIVES = 'quarterly weekly early final rough new old shared private open urgent quiet'.split(' ');
const TAGS = [
	'idea', 'ai', 'ai/claude', 'ai/prompts', 'project/alpha', 'project/beta', 'project/gamma',
	'area/health', 'area/finance', 'area/home', 'work', 'personal', 'reading', 'draft', 'meeting',
	'research', 'travel', 'recipe', 'todo', 'archive', 'review', 'learning/typescript',
	'learning/design', 'people', 'reference',
];
const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
	'base64',
);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

const now = Date.now();
const DAY = 86_400_000;
const dirs = new Set();

function write(path, content, mtime) {
	const full = join(vault, path);
	const dir = dirname(full);
	if (!dirs.has(dir)) {
		mkdirSync(dir, { recursive: true });
		dirs.add(dir);
	}
	writeFileSync(full, content);
	if (mtime !== undefined) utimesSync(full, mtime / 1000, mtime / 1000);
}

function sentence() {
	const length = between(6, 16);
	const words = Array.from({ length }, () => pick(WORDS));
	return `${words.join(' ').replace(/^./, (c) => c.toUpperCase())}.`;
}
const paragraph = () => Array.from({ length: between(2, 5) }, sentence).join(' ');

// The notes that exist, so links can point at them.
const dailyCount = Math.min(730, Math.floor(count * 0.1));
const hubCount = 5;
const regularCount = count - dailyCount - hubCount;

const TOPS = ['Projects', 'Areas', 'Resources', 'Archive'];
const perTop = Math.max(1, Math.ceil(regularCount / 150 / TOPS.length));
const folders = [''];
for (const top of TOPS) {
	for (let k = 0; k < perTop; k++) folders.push(`${top}/${pick(WORDS)} ${k + 1}`);
}

const regular = Array.from({ length: regularCount }, (_, i) => {
	const title = `${pick(ADJECTIVES)} ${pick(WORDS)} ${i + 1}`;
	const folder = chance(0.03) ? '' : pick(folders);
	return { title, path: join(folder, `${title}.md`) };
});
const hubs = Array.from({ length: hubCount }, (_, i) => `Hub ${i + 1}`);
// Hub 1 gets the most links, the last one the fewest.
const HUB_CHANCE = [0.1, 0.03, 0.01, 0.003, 0.001];

for (const [i, note] of regular.entries()) {
	const tags = Array.from({ length: between(0, 4) }, () => pick(TAGS));
	const unique = [...new Set(tags)];
	const lines = [];
	if (unique.length > 0 && chance(0.6)) {
		lines.push('---', 'tags:', ...unique.map((t) => `  - ${t}`));
		if (chance(0.5)) lines.push(`status: ${pick(['draft', 'active', 'done'])}`);
		lines.push('---');
	}
	lines.push(`# ${note.title}`, '');
	const inline = lines[0] === '---' ? [] : unique;
	for (let p = between(1, 4); p > 0; p--) {
		lines.push(paragraph(), '');
		if (chance(0.15)) lines.push(`## ${pick(WORDS)} ${pick(WORDS)}`, '');
	}
	if (chance(0.25)) {
		for (let t = between(1, 5); t > 0; t--) lines.push(`- [${chance(0.6) ? ' ' : 'x'}] ${sentence()}`);
		lines.push('');
	}
	const links = [];
	for (let l = between(0, 6); l > 0; l--) links.push(`[[${pick(regular).title}]]`);
	hubs.forEach((hub, h) => chance(HUB_CHANCE[h] ?? 0) && links.push(`[[${hub}]]`));
	if (links.length > 0) lines.push(`See also ${links.join(', ')}`, '');
	if (chance(0.1)) lines.push(`![[attachments/image-${between(1, 20)}.png]]`, '');
	if (chance(0.05)) lines.push(`![[attachments/document-${between(1, 10)}.pdf]]`, '');
	if (inline.length > 0) lines.push(inline.map((t) => `#${t}`).join(' '), '');
	write(note.path, lines.join('\n'), now - Math.floor(random() * 730 * DAY));
	if (i % 5000 === 4999) process.stdout.write('.');
}

for (const hub of hubs) {
	write(`${hub}.md`, `# ${hub}\n\nA note that many notes link to.\n`, now - Math.floor(random() * 30 * DAY));
}

// Daily notes, one per day ending today, in Journal/YYYY/MM/YYYY-MM-DD.md.
const pad = (n) => String(n).padStart(2, '0');
for (let d = 0; d < dailyCount; d++) {
	// Calendar days, not 24-hour steps, so a daylight saving change doesn't repeat a date.
	const date = new Date(now);
	date.setHours(12, 0, 0, 0);
	date.setDate(date.getDate() - d);
	const name = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
	const lines = [`# ${name}`, '', paragraph(), ''];
	if (chance(0.4)) lines.push(`- [ ] ${sentence()}`, '');
	if (chance(0.5)) lines.push(`Worked on [[${pick(regular).title}]].`, '');
	write(join('Journal', `${date.getFullYear()}`, pad(date.getMonth() + 1), `${name}.md`), lines.join('\n'), date.getTime());
}

for (let i = 1; i <= 20; i++) write(`attachments/image-${i}.png`, PNG);
for (let i = 1; i <= 10; i++) write(`attachments/document-${i}.pdf`, PDF);

// Vault settings: daily notes, bookmarks and the plugin itself.
write(
	'.obsidian/daily-notes.json',
	JSON.stringify({ folder: 'Journal', format: 'YYYY/MM/YYYY-MM-DD' }, null, '\t'),
);
const bookmark = (note) => ({ type: 'file', ctime: now, path: note.path, title: '' });
write(
	'.obsidian/bookmarks.json',
	JSON.stringify(
		{
			items: [
				...Array.from({ length: 12 }, () => bookmark(pick(regular))),
				{ type: 'group', ctime: now, title: 'Group', items: Array.from({ length: 6 }, () => bookmark(pick(regular))) },
			],
		},
		null,
		'\t',
	),
);
write('.obsidian/community-plugins.json', JSON.stringify(['smidig']));

// Link the built files, not the whole repo, so this vault keeps its own data.json.
const pluginDir = join(vault, '.obsidian', 'plugins', 'smidig');
mkdirSync(pluginDir, { recursive: true });
const missing = [];
for (const file of ['main.js', 'manifest.json', 'styles.css']) {
	const source = join(repo, file);
	if (!lstatSync(source, { throwIfNoEntry: false })) {
		missing.push(file);
		continue;
	}
	symlinkSync(source, join(pluginDir, file));
}
write(MARKER, 'Made by scripts/generate-vault.mjs. The script may clear this folder.\n');

console.log(`\nMade ${count} notes in ${vault} (${regularCount} notes, ${dailyCount} daily notes, ${hubCount} hubs).`);
if (missing.length > 0) {
	console.log(`Not linked, because they are missing: ${missing.join(', ')}. Run npm run build or npm run dev first, then make the vault again.`);
}
console.log('Open the folder as a vault in Obsidian, trust the plugin when asked, and enable Smidig.');
