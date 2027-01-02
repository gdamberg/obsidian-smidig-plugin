# Development

## Requirements

- [Node.js](https://nodejs.org) 24 or newer and npm
- [Obsidian](https://obsidian.md) with a vault to test in
- The [Hot Reload](https://github.com/pjeby/hot-reload) community plugin, installed and enabled in that test vault
- `OBSIDIAN_TEST_VAULT` set to the absolute path of the test vault. The repo's `mise.toml` sets it if you use [mise](https://mise.jdx.dev), but any way of exporting it works.

## Workflow

One-time setup:

1. Run `npm install`.
2. Run `npm run dev:link`. This symlinks the repo to `$OBSIDIAN_TEST_VAULT/.obsidian/plugins/smidig`. It refuses to overwrite an existing folder that isn't already a link to this repo.
3. In the test vault, enable **Smidig** in **Settings → Community plugins**.

Build loop:

1. Run `npm run dev`. esbuild rebuilds `main.js` at the repo root on every save, with inline sourcemaps.
2. Edit files under `src/`. Hot Reload reloads the plugin in the vault after each rebuild. If it doesn't, add an empty `.hotreload` file to the repo root.
3. Before pushing, run `npm run build` (type check and production bundle), `npm run lint` and `npm test`.

Plugin settings are saved to `data.json` in the repo root because of the symlink. It is gitignored.

The architecture and the rules for writing a feature are in `AGENTS.md`.

## Tests

`npm test` runs the unit tests, which are the `*.test.ts` files next to the code. They cover the logic that doesn't need Obsidian. Everything that does is checked by hand in the test vault.

- `npm test -- query` runs only the test files whose path contains "query".
- The runner is `scripts/test.mjs`. It bundles the tests with esbuild and runs them with Node's built-in test runner, so there is no test framework to install.
- `obsidian` is replaced by `scripts/obsidian-stub.mjs`, which has only what the tested code needs. Add to it when a tested module needs something else.
- Keep logic that doesn't need Obsidian in its own module, so it can be tested. When you fix a bug in tested logic, add a test that fails without the fix.

## Measuring performance

Use this to find out what gets slow as a vault grows. It has three parts: a big test vault, the **Performance timing** feature, and a routine for reading the numbers.

### 1. Make a big vault

`npm run gen:vault` writes a vault of fake notes to a folder. Build the plugin first, so the plugin files it links to exist.

```
npm run build
npm run gen:vault -- ~/Developer/vaults/big 20000
```

Arguments:

- **Folder.** Required. It must be new or empty, or a vault this script made before. It can't be inside this repo, so the notes never end up in git. The script refuses any other folder that has files in it.
- **Count.** The number of notes. The default is 5000, and the least is 100.
- **`--seed=N`.** The same count and seed always give the same notes, so you can repeat a measurement on the same vault. The default seed is 1.

Running it again on a folder it made before clears the folder and makes it again.

What the vault has:

| What                                                                                                       | How much                                 |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Daily notes in `Journal/YYYY/MM/YYYY-MM-DD.md`, one per day up to today                                    | 10% of the count, at most 730            |
| Hub notes `Hub 1` to `Hub 5`, which many notes link to                                                     | 5                                        |
| Regular notes in nested folders under `Projects`, `Areas`, `Resources` and `Archive`, about 150 per folder | the rest                                 |
| Notes with tags, some of them nested like `project/alpha`                                                  | about half in properties, a third inline |
| Notes with tasks, open and ticked                                                                          | about 25% of the regular notes           |
| Links to other notes, 0 to 6 per note                                                                      | most notes                               |
| Embedded images, and embedded PDFs                                                                         | 10% and 5% of the regular notes          |
| Bookmarks: 12 notes and a group of 6                                                                       |                                          |

Each note has a random modified time within the last two years, and each daily note is modified on its own date. Hub 1 gets links from about 10% of the regular notes, which is about 1,750 notes in a vault of 20,000, and the later hubs get fewer. That makes `Hub 1` the heaviest case for Linked references. The vault's **Daily notes** setting points at `Journal`, and the plugin's files are linked from this repo while `data.json` stays in the vault, so it doesn't share settings with your test vault.

A vault of 20,000 notes is about 78 MB and takes about 2 seconds to make. Try 1,000, 5,000, 20,000 and 50,000 to see how the numbers grow.

Limits: every image is the same one-pixel picture, so thumbnails are tiny, and created times are the time of generation, because they can't be set.

Open it in Obsidian with **Manage vaults → Open folder as vault**. Turn on community plugins when asked, and enable **Smidig** in **Settings → Community plugins**. On a big vault, give Obsidian a while to index the notes the first time.

### 2. Switch on the timing

1. In the vault, go to **Settings → Smidig** and switch on **Performance timing**. It is off by default.
2. Open the developer console with Cmd+Option+I (Ctrl+Shift+I on Windows and Linux).
3. In the console's level menu, tick **Verbose**. The timing lines are written with `console.debug`, which the console hides until you do. Type `Smidig timing` in the filter box to see only them.

While the feature is on, each measurement is one line:

```
Smidig timing: note list: build list: 14.2 ms (312 of 20000 notes)
```

Two commands, in the command palette, only work while the feature is on:

- **Show performance timings** writes a table to the console, one line for each label: how many times it ran, the average, the p95 (the time that 95 out of 100 runs stay under), the largest time, and the total. All times are in milliseconds. The p95 is of the most recent 1000 runs.
- **Reset performance timings** clears the table. Switching the feature off and on again clears it too.

What each label measures:

| Label                        | What it covers                                                                                                                                             | When it runs                                                                                                                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `note list: build list`      | Filtering and sorting all notes for the list. The detail shows how many were listed out of how many notes exist.                                           | Every rebuild: after a note is created, deleted, renamed or saved, when the pane becomes active, after midnight with **Today** or **This week** on, and on every change to the search, chips or sort |
| `note list: draw rows`       | Making the rows that are in view, including their tags, thumbnail and paperclip                                                                            | Every rebuild                                                                                                                                                                                        |
| `note list: build preview`   | Turning one note's text into its two-line preview. Reading the file is not included.                                                                       | For each row that comes into view, unless its preview is already remembered from before                                                                                                              |
| `linked references: collect` | Finding the notes that link to the open note and reading them for the paragraphs. This includes the file reads. The detail shows how many notes link here. | At each refresh: when a note is opened, when the layout changes, and when links change                                                                                                               |
| `linked references: draw`    | Rendering the references block as Markdown                                                                                                                 | Only when the references changed                                                                                                                                                                     |

The count of each label also tells you how often something runs. For example, if `note list: build list` ran 40 times while you typed in one note, the list is being rebuilt more often than you'd want.

Not measured: Obsidian's own work (indexing, the editor), loading thumbnail images, and the drawing that happens while you scroll the list. Only the code in the labels above is timed.

### 3. Run the same steps each time

To compare two versions, or two vault sizes, do the same steps on the same vault and the same Obsidian version.

1. Restart Obsidian. Wait until it has finished indexing.
2. Run **Reset performance timings**.
3. Do one scenario below.
4. Run **Show performance timings**, and copy the table.

Scenarios:

- **Open the note list.** Look at `build list` and `draw rows`. The first run after a restart is slower because Obsidian is still warming up, so run it a second time too.
- **Click into the list from a note,** ten times in a row. The list rebuilds each time the pane becomes active. Check `build list` stays low even though nothing changed.
- **Type in a note for 20 seconds** with the list visible. Look at the count of `build list`, and how long each one took. A rebuild runs after a short pause in typing.
- **Search and filter.** Type a few words, turn on **To do**, **Bookmarked** and a named filter, and change the sort. Each change runs `build list`.
- **Open `Hub 1`.** It has the most links, so it is the heaviest case for `linked references: collect` and `draw`. Compare it with a note that few notes link to.
- **Open `Hub 1` again,** to see what a repeated open costs.

Read the numbers like this:

- **Look at p95 and max, not only the average.** One slow run is what you notice.
- **As a rough guide,** anything under about 50 ms feels instant, and over about 100 ms is noticeable. These are rules of thumb, not limits set by the plugin. A rebuild that runs after a pause in typing matters less than one that runs when you click.
- **Compare how the numbers grow** from 1,000 to 5,000 to 20,000 notes. If `build list` takes ten times as long for ten times as many notes, the cost grows with the vault, and that is the thing to fix. If it stays flat, it doesn't depend on the vault.

Known suspects, found by reading the code and not yet confirmed by numbers:

- The note list rebuilds in full on every update, and each rebuild looks at every note.
- Linked references goes through the links of every note in the vault each time it refreshes, and not only the notes that link to the open one.

### Adding a timer to your own code

Measure through `src/core/timing.ts`, not through the **Performance timing** feature, so that features don't depend on each other:

```ts
import { timed, timedAsync } from '../../core/timing';

const files = timed(
	'note list: build list',
	() => buildList(app, state),
	(files) => `${files.length} notes`,
);
```

- Name the label `feature: step`, so the table groups them.
- The third argument is optional. It adds a note to the log line, and it only runs while timing is on, so it can do some work. Its own time isn't counted.
- While the feature is off, a call costs one flag check. A function that throws isn't recorded.
- `timedAsync` does the same for a function that returns a promise.

## Releasing

From `main`, with a clean working tree:

```
npm run release -- minor      # or patch, major, or an exact version like 0.2.0
```

The script checks that you are on an up-to-date `main`, runs the build and lint, bumps the version in `package.json`, `manifest.json` and `versions.json`, commits, tags (no `v` prefix), asks for confirmation and pushes. Add `--dry-run` to only run the checks, or `--yes` to skip the question. For the very first release, when the current version has no tag yet, it only creates the tag.

The tag starts the **Release Obsidian plugin** workflow, which builds the plugin and creates a **draft** release. Publish that draft on GitHub to make it available to Obsidian and BRAT.
