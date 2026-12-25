// Symlinks this repo into $OBSIDIAN_TEST_VAULT/.obsidian/plugins/<manifest id>
// so `npm run dev` rebuilds land in the vault and Hot Reload picks them up.
import { existsSync, lstatSync, readFileSync, realpathSync, symlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';

const vault = process.env.OBSIDIAN_TEST_VAULT;
if (!vault) {
	console.error('OBSIDIAN_TEST_VAULT is not set. Export it as the path to your test vault.');
	process.exit(1);
}

const repo = resolve(import.meta.dirname, '..');
const { id } = JSON.parse(readFileSync(join(repo, 'manifest.json'), 'utf8'));
const pluginsDir = join(vault, '.obsidian', 'plugins');
const target = join(pluginsDir, id);

if (!existsSync(pluginsDir)) {
	console.error(`Not an Obsidian vault: ${pluginsDir} does not exist.`);
	process.exit(1);
}

if (existsSync(target) || lstatSync(target, { throwIfNoEntry: false })) {
	if (lstatSync(target).isSymbolicLink() && realpathSync(target) === realpathSync(repo)) {
		console.log(`Already linked: ${target}`);
		process.exit(0);
	}
	console.error(`${target} already exists and is not a link to this repo. Remove it first.`);
	process.exit(1);
}

symlinkSync(repo, target, 'dir');
console.log(`Linked ${target} -> ${repo}`);
