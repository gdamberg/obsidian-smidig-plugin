# Smidig

Modular tools for your Obsidian vault. Switch each feature on or off in **Settings → Smidig**.

Requires Obsidian 1.15.0 or newer. Features marked **macOS** do nothing on other platforms.

## Features

### Sidebar and views

| Feature | What it does |
| --- | --- |
| **Calendar view** (macOS) | A month calendar in the sidebar that opens or creates daily notes, shows your events and, optionally, reminders, and writes events into the daily note. |
| **Note list** | A sidebar list of your notes with preview, tags and thumbnail, plus search, sorting and filters. |

### Writing

| Feature | What it does |
| --- | --- |
| **Browser link** (macOS) | Inserts a link to the front tab in Safari, Google Chrome, Arc or Brave. |
| **Embed size** | Sets an image or PDF embed to small, medium or large. |
| **Emoji shortcodes** | Type `:` and at least two characters, such as `:smi`, to pick an emoji. |
| **Natural dates** | Type `@today`, `@tomorrow` or `@next friday` to insert the date. English only. |
| **Text expansion** | Type `;;` and a keyword to insert your own snippet. |

### Note details

| Feature | What it does |
| --- | --- |
| **Apple Notes** (macOS) | Sends a note or selected text to Apple Notes, keeping its formatting. |
| **Last edited** | Shows when the open note was last edited. |
| **Linked references** | Shows backlinks at the bottom of each note, with the surrounding paragraph. |
| **Reminders** (macOS) | Creates an Apple reminder from a note or selected text, linked back to the note. |
| **Toggle properties** | Shows or hides properties in the current note. |

## Install

With [BRAT](https://github.com/TfTHacker/obsidian42-brat), add `gdamberg/obsidian-smidig-plugin`.

To install by hand, download `main.js`, `manifest.json` and `styles.css` from a [release](https://github.com/gdamberg/obsidian-smidig-plugin/releases) into `<your vault>/.obsidian/plugins/smidig/`, then enable **Smidig** in **Settings → Community plugins**.

## Before you start

- **Calendar view** needs the core **Daily notes** plugin.
- **Linked references** needs **Backlinks in document** turned off in the core Backlinks plugin.
- The **Bookmarked** filter in the note list needs the core **Bookmarks** plugin.

## Using the features

Commands are in the command palette. You can give them hotkeys in **Settings → Hotkeys**.

### Calendar view

Run **Open calendar** or select the calendar icon in the ribbon. Select a day to open its daily note. Select an event to see its details, join a video call or choose **Create event note**, which writes the event into that day's note.

To change how events are written, open the **Event notes** page in the Calendar view settings. There you can also use your own note as the template.

### Note list

Run **Open note list** or **Search the note list**. The search box matches note names and paths, not note text.

| Search | Finds |
| --- | --- |
| `"two words"` | the phrase |
| `#tag` | notes with the tag or a nested tag |
| `folder:name` | notes in that folder and its subfolders |
| `is:todo` | notes with open tasks |
| `-term` | everything except matches |

Save searches you use often as **named filters** in the settings.

### Writing shortcuts

Natural dates and text expansion triggers must start a line or follow a space. You can change both triggers and the date formats in the settings.

Add snippets under **Settings → Smidig → Text expansion**. Snippets can contain `{{date}}`, `{{time}}`, `{{title}}` and `$0` (where the cursor ends up).

### Embed size

Right-click an embed, or put the cursor on it and run **Set embed size to small**, **medium** or **large**. Set the pixel sizes in the settings.

### Browser link

Run **Insert link to current browser tab**. Selected text becomes the link text. Choose the browser in the settings.

### Apple Notes and Reminders

Run **Create Apple Note** or **Create reminder**, or use the right-click menu. Smidig saves a link to the new item in the note's properties, and an icon in the note header opens it. Apple Notes does not link back to Obsidian.

### Toggle properties

Select the eye icon at the top of the note, or run **Show or hide properties in the current note**.

## Privacy and permissions

The macOS features ask for permission the first time they need it. You can change this in **System Settings → Privacy & Security**.

| Feature | Access |
| --- | --- |
| Calendar view | Reads your calendars, and your reminders if **Show reminders** is on. |
| Apple Notes | Controls Notes to read folders and to create and open notes. |
| Reminders | Reads your lists and creates reminders. |
| Browser link | Reads the title and address of the front tab. |

Text you send to Apple Notes or Reminders may sync to iCloud. A reminder's link back includes your vault name and the note path.

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md).

## License

[MIT](LICENSE)
