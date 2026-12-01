# Editor tabs and downloads

The top tabs offer **Normal Piskel** (the original layout and tool set) and
**Our version** (the enhanced editor with bottom frames/layers and studios).
The original editor is compiled from the pinned upstream source described in
[vendor/README.md](vendor/README.md).

Normal Piskel is the default on a first visit; the last selected view is remembered.

Both tabs share the **same current drawing**. Switching carries every frame and
layer, project name, animation speed, selected cel and drawing colors. Groups,
partial transparency, saved effects, masks, rigging, joint paths, tiles, particles
and embedded assets remain editable. The original tools and layout stay in Normal
Piskel; the common project format and renderer preserve our extra data there.

Edits made in either view appear in the other when you switch. Switching without
editing retains the existing undo history. Incoming edits from the other view
form an undoable step; switching into a fresh editor does not add an empty-canvas
undo step. The chosen download version also follows the drawing.

Finish an open studio/import dialog or apply/cancel an unfinished layer preview
before switching. A naming popup stays visible until downloaded or cancelled.
The last selected tab is remembered. Browser save libraries and UI preferences
remain separate, while downloaded `.piskel` files in both views preserve the whole
project. Save a file before refreshing or closing the page as usual.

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
