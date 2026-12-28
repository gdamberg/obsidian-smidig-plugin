# Smidig

Modular tools for your [Obsidian](https://obsidian.md) vault. Smidig is one plugin made of small features, and you switch each one on or off in **Settings → Smidig**. Features that have settings get a page of their own there.

## Features

### Note list

A sidebar list of your notes, in the style of Apple Notes or Bear. It is only the list, with no folder tree or tag tree.

- **Rows** have a fixed height. Each shows the note name, a two-line preview, the tags, the first embedded image as a thumbnail, and a paperclip if the note has an attachment such as a PDF.
- **Search box** matches note names and paths, not note text. It understands `"phrases"`, `#tag`, `folder:name` and `is:todo`, and a `-` in front leaves matching notes out.
- **Quick filters** are chips under the filter icon: **Today**, **This week**, **Bookmarked**, **To do** and **Hide daily notes**. Chips and the search box combine, so each one you turn on narrows the list. You can add your own chips, each with a name and a search, in **Settings → Smidig → Note list**.
- **Sort** by Modified, Created or Title, in both directions.
- **Bookmarked notes** are pinned to the top and get a small bookmark icon. A setting turns the pinning off.
- **Right-click** a row for Obsidian's file menu. The arrow keys move between rows, and Enter opens a note.
- Notes that match **Settings → Files and links → Excluded files** are not listed.

Open it from the ribbon icon or with the command **Open note list**. The command **Search the note list** puts the cursor in the search box. Neither has a default hotkey.

### Calendar view

A month calendar in the left sidebar that opens and creates your daily notes. It shows your Mac Calendar events and can write them into the daily note. **It works on macOS only.** On other systems the feature does nothing and the rest of the plugin works as usual.

- **Month view.** Today is bold, weekends are dimmed, and days that have a daily note get a small dash. The target icon jumps to today and opens today's note. Week numbers are optional.
- **Daily notes.** Selecting a day opens that day's note, and creates it first if needed. It uses the core **Daily notes** plugin's folder, date format and template. The selected day follows the daily note you have open.
- **Events.** Below the month, the panel lists the selected day's events from the Calendar app. All-day events come first. Each shows its calendar colour, time and location. Declined and cancelled events are hidden. Select an event for a popup with its notes, URL, a **Join** link for Meet, Zoom, Teams and Webex, and **Open in Calendar**. The refresh icon reloads the day.
- **Event notes.** **Create event note** in the popup writes the event into the daily note of the day you are viewing, under a heading you choose. Set the heading, the order of events, skipping events already in the note, the attendee limit and links for recurring meetings in **Settings → Smidig → Calendar view → Event notes**. A note you choose is the template. It can use `{{time}}`, `{{title}}`, `{{attendees}}`, `{{location}}`, `{{meeting-link}}`, `{{url}}` and `{{notes}}`, and **Create template note** makes a starting point.

The first time it reads your calendar, macOS asks whether Obsidian may access your calendars. See [Privacy and permissions](#privacy-and-permissions).

### Linked references

Shows the notes that link to the open note at the bottom of it, as Logseq and Reflect do. Each reference is the text from the line with the link up to the next empty line, rendered as Markdown. The whole block and each note can be collapsed. You can sort the notes by modified time or by name.

It turns itself off, with a notice, while the core **Backlinks** plugin shows backlinks in the document, so you don't get two blocks. Turn off **Backlinks in document** in that plugin to use Linked references.

### Toggle properties

A button in the note's header, next to the edit and reading switch, that shows or hides properties for the current note only. Your **Settings → Editor → Properties in document** setting stays the default for every note. The choice is never saved, so the next time you open the note it follows your setting. The command **Show or hide properties in the current note** does the same, and you can give it a hotkey.

It is inactive in source mode, and when your **Properties in document** setting is **Source**.

### Last edited

Shows when the open note was last edited, at the top of the note, in the status bar, or both. The time can be relative (2 hours ago), ISO, or in your system's format.

## Installation

Smidig needs Obsidian 1.15.0 or newer.

**With BRAT.** Install the [BRAT](https://github.com/TfTHacker/obsidian42-brat) community plugin, choose **Add beta plugin**, and enter `gdamberg/obsidian-smidig-plugin`.

**By hand.**

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/gdamberg/obsidian-smidig-plugin/releases/latest).
2. Put them in a folder named `smidig` inside `<your vault>/.obsidian/plugins/`.
3. In Obsidian, enable **Smidig** in **Settings → Community plugins**.

All features are on after a fresh install. Switch off the ones you don't want in **Settings → Smidig**.

## Privacy and permissions

- Smidig makes no network requests and collects no data. Everything stays on your computer.
- **Calendar view** reads your events through macOS's own calendar system, using a small script run with `osascript`. It only reads. It never changes or deletes an event, and it never sends anything anywhere. macOS asks for your permission the first time, and you can remove it in **System Settings → Privacy & Security → Calendars**. The feature does nothing on other systems.
- Obsidian has no public way to read some of its own settings, so a few features read them through undocumented parts of Obsidian: the **Properties in document** setting, the **Daily notes**, **Bookmarks**, **Templates** and **Backlinks** core plugins' options, and the **Excluded files** setting. If Obsidian changes them, the affected feature may stop working. Toggle properties checks this when it loads and turns itself off with a notice.

## Development

### Requirements

- [Node.js](https://nodejs.org) 24 or newer and npm
- [Obsidian](https://obsidian.md) with a vault to test in
- The [Hot Reload](https://github.com/pjeby/hot-reload) community plugin, installed and enabled in that test vault
- `OBSIDIAN_TEST_VAULT` set to the absolute path of the test vault. The repo's `mise.toml` sets it if you use [mise](https://mise.jdx.dev), but any way of exporting it works.

### Workflow

One-time setup:

1. Run `npm install`.
2. Run `npm run dev:link`. This symlinks the repo to `$OBSIDIAN_TEST_VAULT/.obsidian/plugins/smidig`. It refuses to overwrite an existing folder that isn't already a link to this repo.
3. In the test vault, enable **Smidig** in **Settings → Community plugins**.

Build loop:

1. Run `npm run dev`. esbuild rebuilds `main.js` at the repo root on every save, with inline sourcemaps.
2. Edit files under `src/`. Hot Reload reloads the plugin in the vault after each rebuild. If it doesn't, add an empty `.hotreload` file to the repo root.
3. Before pushing, run `npm run build` (type check and production bundle) and `npm run lint`.

Plugin settings are saved to `data.json` in the repo root because of the symlink. It is gitignored.

### Architecture

Each feature lives in its own folder under `src/features/` and is listed once in `src/features/index.ts`. `AGENTS.md` describes the layout, the rules for features and the settings design.

### Releasing

From `main`, with a clean working tree:

```
npm run release -- minor      # or patch, major, or an exact version like 0.2.0
```

The script checks that you are on an up-to-date `main`, runs the build and lint, bumps the version in `package.json`, `manifest.json` and `versions.json`, commits, tags (no `v` prefix), asks for confirmation and pushes. Add `--dry-run` to only run the checks, or `--yes` to skip the question. For the very first release, when the current version has no tag yet, it only creates the tag.

The tag starts the **Release Obsidian plugin** workflow, which builds the plugin and creates a **draft** release. Publish that draft on GitHub to make it available to Obsidian and BRAT.

## License

[MIT](LICENSE)
