# Obsidian community plugin

## Project overview

- Target: Obsidian Community Plugin (TypeScript → bundled JavaScript).
- Entry point: `src/main.ts` compiled to `main.js` and loaded by Obsidian.
- Required release artifacts: `main.js`, `manifest.json`, and optional `styles.css`.

## Smidig architecture

Smidig is one plugin made of independent **features**, each of which the user can switch on or off. This section is specific to this repo and wins over the generic examples below (for instance "Organize code across multiple files").

### Layout

```
src/
  main.ts                 # lifecycle only: resolve settings, start FeatureManager, add settings tab
  settings.ts             # SmidigSettings shape and resolveSettings() (merges saved data with defaults)
  core/
    feature.ts            # Feature base class, FeatureDefinition, defineFeature()
    feature-manager.ts    # owns running features, enable/disable, per-feature settings access
    settings-tab.ts       # declarative settings tab built from the feature definitions
  features/
    index.ts              # FEATURES: the one list of all features (the order of the list only matters for the Other group)
    <feature-id>/index.ts # one folder per feature; private helpers (modals, settings) stay inside
```

### Rules

- **A feature is an Obsidian `Component`.** Switching it on creates a fresh instance and calls `plugin.addChild()`; switching it off calls `removeChild()`, which unloads it. Never reuse an instance after it unloaded.
- **Use the feature's own `register*` helpers** (`registerEvent`, `registerDomEvent`, `registerInterval`, `register`), never the plugin's. The plugin's last until the whole plugin unloads, so they would leak when a feature is toggled off.
- **Use the `Feature` helpers** `addCommand`, `addRibbonIcon` and `addStatusBarItem`. Obsidian can't remove commands at runtime, so `addCommand` wraps the callbacks to hide the command while the feature is off. The other two remove their element on unload. Command ids stay stable.
- **Declare features with `defineFeature({ id, name, description, category?, defaultEnabled?, defaultSettings?, settings?, create })`** and list them in `features/index.ts`. Adding a feature means one folder plus one line there, and a `category` from `core/categories.ts`. A feature only for developers goes in the list behind `__DEV__` (true for `npm run dev`, false in every production build, releases included), so it is not shipped. A feature's `id` is its settings key: never rename it after release.
- **Defaults:** `defaultEnabled` is true unless set; set it to false only for a feature that should start off. Features that only need a toggle omit `defaultSettings` and `settings`.
- **Settings storage** in `data.json` is `{ features: { [id]: { enabled, settings } } }`. `resolveSettings()` fills in defaults per feature, so new features and new settings never break an existing file, and it keeps state for unknown ids.
- **Settings UI is declarative** (Obsidian 1.13+ `getSettingDefinitions()`), so every row is searchable. A feature lists its rows in `defineFeature({ settings })` as data, with plain control keys such as `text`. The tab turns them into `<id>.settings.<key>` and puts them on a subpage of their own, together with the feature's on/off toggle, so the main page stays short. The main page shows the subpage link with On or Off. The rows are hidden while the feature is off. Toggle-only features have no subpage and keep their toggle on the main page. Rows live on the definition, not the instance, because an instance only exists while the feature is on. Don't add imperative `display()` code.
- **React to setting changes** with the optional `onSettingsChange()` method on the feature. The manager calls it after saving. Read `this.settings` at use time instead of caching values.
- **Features must not depend on each other.** If that need appears, add a `requires` check in the manager instead of importing across feature folders.
- `main.ts` stays lifecycle-only. A failing feature must not stop the others: the manager catches errors at start.

### Settings design (the owner's preferences)

Follow these for every new feature. The mechanics are in the rules above.

- **Keep the main settings page short.** It has one entry per feature and nothing else. The entries are grouped under a few headings (`core/categories.ts`), so pick a `category` for a new feature. A feature without one lands under Other, and a new heading is added in that one file.
- **Toggle-only feature:** its on/off toggle sits on the main page.
- **Feature with settings:** it appears on the main page as a link to its own subpage, showing On or Off. The subpage starts with the feature's on/off toggle, followed by all of its settings. Don't scatter a feature's settings across pages or leave its toggle on the main page.
- **Settings appear only while the feature is on.** The toggle itself always stays visible.
- **Use a dropdown when the user chooses where or how something is shown.** For example, a placement setting offers the possible locations in one dropdown. Don't use a set of toggles for options that describe one choice. Add a "both" option when combining locations makes sense.
- **Many settings: group them.** A feature's `settings` can hold `{ type: 'group', heading, items }` to put related rows under a heading, and `{ type: 'page', name, desc, items }` for a subpage of its own page when a topic is big enough, such as how events are written into a note. Rows inside them are hidden while the feature is off, like the others.
- **Everything searchable.** Define rows declaratively with clear names, so Obsidian's settings search finds them.

### Dev workflow

`manifest.json` has `minAppVersion` 1.15.0. The repo is symlinked into the test vault by `npm run dev:link` (needs `OBSIDIAN_TEST_VAULT`), and Hot Reload picks up `npm run dev` rebuilds. See `DEVELOPMENT.md`.

## Environment & tooling

- Node.js: 24 or newer (CI tests 24 and 26; `mise.toml` pins 24 locally).
- **Package manager: npm** (required for this sample - `package.json` defines npm scripts and dependencies).
- **Bundler: esbuild** (required for this sample - `esbuild.config.mjs` and build scripts depend on it). Alternative bundlers like Rollup or webpack are acceptable for other projects if they bundle all external dependencies into `main.js`.
- Types: `obsidian` type definitions.

**Note**: This sample project has specific technical dependencies on npm and esbuild. If you're creating a plugin from scratch, you can choose different tools, but you'll need to replace the build configuration accordingly.

### Install

```bash
npm install
```

### Dev (watch)

```bash
npm run dev
```

### Production build

```bash
npm run build
```

## Linting

- ESLint is preconfigured with `eslint-plugin-obsidianmd` for Obsidian-specific rules.
- Run `npm run lint` to lint the project.
- A GitHub Action automatically lints every commit on all branches.

## File & folder conventions

- **Organize code into multiple files**: Split functionality across separate modules rather than putting everything in `main.ts`.
- Source lives in `src/`. Keep `main.ts` small and focused on plugin lifecycle (loading, unloading, registering commands).
- **Example file structure**:
    ```
    src/
      main.ts           # Plugin entry point, lifecycle management
      settings.ts       # Settings interface and defaults
      commands/         # Command implementations
        command1.ts
        command2.ts
      ui/              # UI components, modals, views
        modal.ts
        view.ts
      utils/           # Utility functions, helpers
        helpers.ts
        constants.ts
      types.ts         # TypeScript interfaces and types
    ```
- **Do not commit build artifacts**: Never commit `node_modules/`, `main.js`, or other generated files to version control.
- Keep the plugin small. Avoid large dependencies. Prefer browser-compatible packages.
- Generated output should be placed at the plugin root or `dist/` depending on your build setup. Release artifacts must end up at the top level of the plugin folder in the vault (`main.js`, `manifest.json`, `styles.css`).

## Manifest rules (`manifest.json`)

- Must include (non-exhaustive):
    - `id` (plugin ID; for local dev it should match the folder name)
    - `name`
    - `version` (Semantic Versioning `x.y.z`)
    - `minAppVersion`
    - `description`
    - `isDesktopOnly` (boolean)
    - Optional: `author`, `authorUrl`, `fundingUrl` (string or map)
- Never change `id` after release. Treat it as stable API.
- Keep `minAppVersion` accurate when using newer APIs.
- Canonical requirements are coded here: https://github.com/obsidianmd/obsidian-releases/blob/master/.github/workflows/validate-plugin-entry.yml

## Testing

- **Unit tests:** logic that doesn't need Obsidian (parsing, text building, date and setting rules) has tests next to it in `*.test.ts` files. Run `npm test`, or `npm test -- query` for the files whose path contains "query". They use Node's built-in test runner, and `scripts/test.mjs` bundles them with esbuild. `obsidian` is replaced by `scripts/obsidian-stub.mjs`, which has only the few helpers the tested code uses. Add to the stub when a tested module needs another one. CI runs the tests.
- Keep Obsidian-free logic in its own module so it can be tested, as `query.ts` and `insert.ts` are. Views, settings rows and anything that needs a live `App` are checked by hand in Obsidian.
- When you fix a bug in tested logic, add a test that fails without the fix.
- Manual install for testing: copy `main.js`, `manifest.json`, `styles.css` (if any) to:
    ```
    <Vault>/.obsidian/plugins/<plugin-id>/
    ```
- Reload Obsidian and enable the plugin in **Settings → Community plugins**.

## Commands & settings

- Any user-facing commands should be added via `this.addCommand(...)`.
- If the plugin has configuration, provide a settings tab and sensible defaults.
- Persist settings using `this.loadData()` / `this.saveData()`.
- Use stable command IDs; avoid renaming once released.

## Versioning & releases

- Bump `version` in `manifest.json` (SemVer) and update `versions.json` to map plugin version → minimum app version.
- Create a GitHub release whose tag exactly matches `manifest.json`'s `version`. Do not use a leading `v`.
- Attach `manifest.json`, `main.js`, and `styles.css` (if present) to the release as individual assets.
- After the initial release, follow the process to add/update your plugin in the community catalog as required.

## Security, privacy, and compliance

Follow Obsidian's **Developer Policies** and **Plugin Guidelines**. In particular:

- Default to local/offline operation. Only make network requests when essential to the feature.
- No hidden telemetry. If you collect optional analytics or call third-party services, require explicit opt-in and document clearly in `README.md` and in settings.
- Never execute remote code, fetch and eval scripts, or auto-update plugin code outside of normal releases.
- Minimize scope: read/write only what's necessary inside the vault. Do not access files outside the vault.
- Clearly disclose any external services used, data sent, and risks.
- Respect user privacy. Do not collect vault contents, filenames, or personal information unless absolutely necessary and explicitly consented.
- Avoid deceptive patterns, ads, or spammy notifications.
- Register and clean up all DOM, app, and interval listeners using the provided `register*` helpers so the plugin unloads safely.

## UX & copy guidelines (for UI text, commands, settings)

- Prefer sentence case for headings, buttons, and titles.
- Use clear, action-oriented imperatives in step-by-step copy.
- Use **bold** to indicate literal UI labels. Prefer "select" for interactions.
- Use arrow notation for navigation: **Settings → Community plugins**.
- Keep in-app strings short, consistent, and free of jargon.

## Performance

- Keep startup light. Defer heavy work until needed.
- Avoid long-running tasks during `onload`; use lazy initialization.
- Batch disk access and avoid excessive vault scans.
- Debounce/throttle expensive operations in response to file system events.

## Coding conventions

- TypeScript with `"strict": true` preferred.
- **Keep `main.ts` minimal**: Focus only on plugin lifecycle (onload, onunload, addCommand calls). Delegate all feature logic to separate modules.
- **Split large files**: If any file exceeds ~200-300 lines, consider breaking it into smaller, focused modules.
- **Use clear module boundaries**: Each file should have a single, well-defined responsibility.
- Bundle everything into `main.js` (no unbundled runtime deps).
- Avoid Node/Electron APIs if you want mobile compatibility; set `isDesktopOnly` accordingly.
- Prefer `async/await` over promise chains; handle errors gracefully.

## Mobile

- Where feasible, test on iOS and Android.
- Don't assume desktop-only behavior unless `isDesktopOnly` is `true`.
- Avoid large in-memory structures; be mindful of memory and storage constraints.

## Agent do/don't

**Do**

- Add commands with stable IDs (don't rename once released).
- Provide defaults and validation in settings.
- Write idempotent code paths so reload/unload doesn't leak listeners or intervals.
- Use `this.register*` helpers for everything that needs cleanup.

**Don't**

- Introduce network calls without an obvious user-facing reason and documentation.
- Ship features that require cloud services without clear disclosure and explicit opt-in.
- Store or transmit vault contents unless essential and consented.

## Common tasks

### Organize code across multiple files

**main.ts** (minimal, lifecycle only):

```ts
import { Plugin } from 'obsidian';
import { MySettings, DEFAULT_SETTINGS } from './settings';
import { registerCommands } from './commands';

export default class MyPlugin extends Plugin {
	settings!: MySettings;

	async onload() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			(await this.loadData()) as Partial<MySettings>,
		);
		registerCommands(this);
	}
}
```

**settings.ts**:

```ts
export interface MySettings {
	enabled: boolean;
	apiKey: string;
}

export const DEFAULT_SETTINGS: MySettings = {
	enabled: true,
	apiKey: '',
};
```

**commands/index.ts**:

```ts
import { Plugin } from 'obsidian';
import { doSomething } from './my-command';

export function registerCommands(plugin: Plugin) {
	plugin.addCommand({
		id: 'do-something',
		name: 'Do something',
		callback: () => doSomething(plugin),
	});
}
```

### Add a command

```ts
this.addCommand({
	id: 'your-command-id',
	name: 'Do the thing',
	callback: () => this.doTheThing(),
});
```

### Persist settings

```ts
interface MySettings { enabled: boolean }
const DEFAULT_SETTINGS: MySettings = { enabled: true };

async onload() {
  this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData() as Partial<MySettings>);
  await this.saveData(this.settings);
}
```

### Register listeners safely

```ts
this.registerEvent(
	this.app.workspace.on('file-open', (f) => {
		/* ... */
	}),
);
this.registerDomEvent(activeWindow, 'resize', () => {
	/* ... */
});
this.registerInterval(
	window.setInterval(() => {
		/* ... */
	}, 1000),
);
```

## Troubleshooting

- Plugin doesn't load after build: ensure `main.js` and `manifest.json` are at the top level of the plugin folder under `<Vault>/.obsidian/plugins/<plugin-id>/`.
- Build issues: if `main.js` is missing, run `npm run build` or `npm run dev` to compile your TypeScript source code.
- Commands not appearing: verify `addCommand` runs after `onload` and IDs are unique.
- Settings not persisting: ensure `loadData`/`saveData` are awaited and you re-render the UI after changes.
- Mobile-only issues: confirm you're not using desktop-only APIs; check `isDesktopOnly` and adjust.

## References

- Obsidian sample plugin: https://github.com/obsidianmd/obsidian-sample-plugin
- API documentation: https://docs.obsidian.md
- Developer policies: https://docs.obsidian.md/Developer+policies
- Plugin guidelines: https://docs.obsidian.md/Plugins/Releasing/Plugin+guidelines
- Style guide: https://help.obsidian.md/style-guide
