// Runs the unit tests: every src/**/*.test.ts, bundled with esbuild and run
// with Node's built-in test runner. `obsidian` is replaced by a small stub.
//
//   npm test                 run all tests
//   npm test -- query        only test files whose path contains "query"
import { build } from 'esbuild';
import { globSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = resolve(import.meta.dirname, '..');
const filters = process.argv.slice(2);
const entries = globSync('src/**/*.test.ts', { cwd: root })
	.filter((file) => filters.every((f) => file.includes(f)))
	.map((file) => join(root, file));

if (entries.length === 0) {
	console.error('No test files found.');
	process.exit(1);
}

// Inside node_modules, so the bundles can find `moment` when they run. The
// folder is the same every time and cleared first, so an interrupted run
// leaves nothing that piles up.
const out = join(root, 'node_modules', '.cache', 'smidig-test');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
try {
	await build({
		entryPoints: entries,
		outdir: out,
		outbase: join(root, 'src'),
		bundle: true,
		platform: 'node',
		format: 'esm',
		target: 'node24',
		sourcemap: 'inline',
		logLevel: 'warning',
		define: { __DEV__: 'true' },
		alias: { obsidian: join(root, 'scripts', 'obsidian-stub.mjs') },
		// The stub imports moment, which is a package, not source.
		external: ['moment'],
		// Keep each test file as its own output, named like its source.
		entryNames: '[dir]/[name]',
	});
	const files = entries.map((file) =>
		join(out, file.slice(join(root, 'src').length).replace(/\.ts$/, '.js')),
	);
	const result = spawnSync(
		process.execPath,
		['--enable-source-maps', '--test', ...files],
		{ stdio: 'inherit', cwd: root },
	);
	process.exitCode = result.status ?? 1;
} finally {
	rmSync(out, { recursive: true, force: true });
}
