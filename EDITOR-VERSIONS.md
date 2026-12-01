# Editor tabs and downloads

The top tabs offer **Normal Piskel** (the original layout and tool set) and
**Our version** (the enhanced editor with bottom frames/layers and studios).
The original editor is compiled from the pinned upstream source described in
[vendor/README.md](vendor/README.md).

Each editor has its own working project and undo history. Switching tabs keeps
both editors mounted, with their drawing, layers, settings and unfinished work
intact. The last selected tab is remembered in this browser. Browser saves,
backups and preferences for Normal Piskel use separate storage names. Download
and import a `.piskel` file to open artwork in another editor or device.

When downloading a **GIF** or **.piskel project** in either editor:

1. Unnamed projects ask for **Name** and **Version**. Named projects ask only
   for **Version**, with the project name shown above it.
2. The file name updates as you type: `Knight-v2.gif`, `Knight-v2.1.piskel`.
   A version entered as `v3` produces `Knight-v3`, without duplicating the `v`.
3. **Download** uses that exact name (subject to the browser's usual handling
   of an existing file). The project keeps its name, so later downloads only
   need a version. The last entered version is suggested for that project
   during this session; versions are entered by the artist, not auto-incremented.
4. **Cancel** or **Escape** dismisses the prompt without downloading or renaming
   the project. Both fields must contain a value before downloading.

Filename path characters are replaced with hyphens. Unicode names are supported;
typing `.gif` or `.piskel` in the name does not duplicate the extension.
Tile Studio's **Download project (.piskel)** uses the same prompt and preserves
the whole project, including artwork, rigging, tiles and maps.

The tabs support Left/Right, Home and End keys. Shortcuts act on the active
editor. Switching is held while a download naming form is open so the form
cannot be left hidden behind another editor.

`npm run build` builds both editors offline. `npm run test:pages` includes actual
GIF decoding, project-file round trips, naming, cancellation, filename safety,
keyboard navigation and project retention in both tabs.
