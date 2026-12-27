// Usage: npm run release -- <patch|minor|major|x.y.z> [--yes] [--dry-run]
//
// Checks the repo, bumps the version with `npm version` (package.json,
// manifest.json, versions.json, commit, tag), then pushes the commit and tag.
// Pushing the tag starts .github/workflows/release.yml, which builds and
// creates a DRAFT release. Publish that draft on GitHub afterwards.
//
// If the requested version is already the current one and has no tag yet
// (the first release), it only creates the tag.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const bump = args.find((a) => !a.startsWith('--'));
const dryRun = flags.has('--dry-run');

const run = (cmd, cmdArgs, opts = {}) =>
	execFileSync(cmd, cmdArgs, { encoding: 'utf8', stdio: 'pipe', ...opts }).trim();
const show = (cmd, cmdArgs) =>
	execFileSync(cmd, cmdArgs, { stdio: 'inherit' });
const fail = (msg) => {
	console.error(`\nRelease stopped: ${msg}`);
	process.exit(1);
};

if (!bump || !/^(patch|minor|major|\d+\.\d+\.\d+)$/.test(bump)) {
	fail('give patch, minor, major or an exact version like 0.2.0.');
}

const readVersion = (file) => JSON.parse(readFileSync(file, 'utf8')).version;
const current = readVersion('package.json');
if (readVersion('manifest.json') !== current) {
	fail('package.json and manifest.json have different versions.');
}

// 1. Repo state
if (run('git', ['branch', '--show-current']) !== 'main') {
	fail('releases are made from main. Merge your work first.');
}
if (run('git', ['status', '--porcelain'])) {
	fail('the working tree is not clean. Commit or stash first.');
}
run('git', ['fetch', 'origin', 'main', '--tags']);
if (run('git', ['rev-list', '--count', 'HEAD..origin/main']) !== '0') {
	fail('main is behind origin/main. Pull first.');
}

// 2. Same checks as CI
console.log('Building and linting...');
show('npm', ['run', 'build']);
show('npm', ['run', 'lint']);
if (run('git', ['status', '--porcelain'])) {
	fail('the build changed tracked files. Check git status.');
}

// 3. Work out the new version
const tagExists = (tag) => run('git', ['tag', '--list', tag]) === tag;
const tagOnly = bump === current && !tagExists(current);
let next;
if (tagOnly) {
	next = current;
} else if (/^\d/.test(bump)) {
	next = bump;
} else {
	const [maj, min, pat] = current.split('.').map(Number);
	next =
		bump === 'major'
			? `${maj + 1}.0.0`
			: bump === 'minor'
				? `${maj}.${min + 1}.0`
				: `${maj}.${min}.${pat + 1}`;
}
if (!tagOnly && tagExists(next)) fail(`tag ${next} already exists.`);

console.log(
	tagOnly
		? `\nWill tag ${next} (the current version) and push main and the tag.`
		: `\nWill bump ${current} -> ${next}, commit, tag and push main and the tag.`,
);
if (dryRun) {
	console.log('Dry run: nothing changed.');
	process.exit(0);
}

if (!flags.has('--yes')) {
	const rl = createInterface({ input: process.stdin, output: process.stdout });
	const answer = await rl.question('Continue? (y/N) ');
	rl.close();
	if (answer.trim().toLowerCase() !== 'y') fail('cancelled.');
}

// 4. Bump, tag, push
if (tagOnly) show('git', ['tag', next]);
else show('npm', ['version', next]);
show('git', ['push', 'origin', 'main', next]);

console.log(
	`\nPushed ${next}. When the "Release Obsidian plugin" workflow finishes,\n` +
		'publish the draft release on GitHub.',
);
