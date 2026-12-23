# Editor tabs and downloads

The top tabs offer **Student version** (the classic layout) and
**Testing version** (the enhanced editor with bottom frames/layers).
The original editor is compiled from the pinned upstream source described in
[vendor/README.md](vendor/README.md).

Both views include **Palette Helper** beside the eyedropper. The same helper is
available in Lesson 2.2; it opens without switching drawing tools.

The **Student version** opens on the first visit. The site remembers your last
tab. Student starts with the drawing centered at 80% of the zoom that would
fill the available space, up to 16×. Press **0** to restore this view.

In either tab, find **Transform** above **Palettes**. Click **90°** or **45°**
to rotate counterclockwise. Hold **Alt** (**Option** on Mac) for clockwise.
Add **Shift** for every frame and **Ctrl** (**Command** on Mac) for all
unlocked layers. You can combine these keys. With either button focused,
**Enter** or **Space** works like a click. Consecutive turns use the original
pixels until you edit the artwork, even when switching tabs.

In both editors, diagonal turns use edge cleanup adapted from Astropulse's
CleanRotate 1.0.0 (MIT). It picks existing pixel colors, including transparency,
to keep outlines connected. Single-pixel details can still change. Both editors
retain exact quarter turns and the existing canvas size.

Drag the gold grip on the right edge of Tools to change its width in either
editor. Double-click the grip or press Home while it has focus to reset it.
Each editor remembers its own width.

Both tabs share the **same current drawing**. Switching carries every frame and
layer, project name, animation speed, selected cel and drawing colors. Groups,
partial transparency, saved effects, masks, rigging, joint paths, tiles, particles
and embedded assets remain editable. The Student version keeps the classic
layout and preserves the extra project data.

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

1. Use the existing **Save as .piskel** or GIF **Download** button. If the
   drawing is unnamed, enter **Name** and **Version**. Blank names and default
   titles like `New Piskel`, including timestamped copies, are not accepted.
2. The file name updates as you type: `Knight-v2.gif`, `Knight-v2.1.piskel`.
   A version entered as `v3` produces `Knight-v3`, without duplicating the `v`.
3. **Download** uses that exact name (subject to the browser's usual handling
   of an existing file). Named drawings download immediately. Both formats
   and editor tabs share the project's version for this session (default: 1).
   **Shift-click** the same button to choose another version.
4. **Cancel** or **Escape** dismisses the prompt without downloading or renaming
   the project. Both fields must contain a value before downloading.

Filename path characters are replaced with hyphens. Unicode names are supported;
typing `.gif` or `.piskel` in the name does not duplicate the extension.
Tile Studio's **Download project (.piskel)** still asks for a version and preserves
the whole project, including artwork, rigging, tiles and maps.

The tabs support Left/Right, Home and End keys. Shortcuts act on the active
editor. Switching is held while a download naming form is open so the form
cannot be left hidden behind another editor.

`npm run build` builds both editors offline. `npm run test:pages` includes actual
GIF decoding, project-file round trips, naming, cancellation, filename safety,
keyboard navigation and project retention in both tabs.

Drop one or several **.piskel** files anywhere in either editor, or use **Add files**
in the top bar. Each opens as a separate editable project. Use the arrows to cycle
(the ends wrap around), or choose directly from the dropdown above the project
title. The same list is available in both editor views.

Classroom filenames such as `New Piskel-20261209-110630 - First Last.piskel`
show **First Last** first, followed by the original artwork filename. Versioned
filenames such as `Knight-v2_First Last.piskel` also show the student suffix.
Full first and last names, spaces, accents and other Unicode text stay intact.
Files without a student suffix keep their filename. File contents and project
names are not renamed by browsing.

Edits, frames, layers and project metadata stay in memory while cycling. Any
existing drawing is retained as a separate “current drawing” entry when files
are first added. More drops append to the list; invalid files are reported and
skipped. Download edits before closing or refreshing the page. Undo starts with
the selected file so it cannot restore another student's drawing. Finish open
dialogs or layer previews before changing files.

Student version now shares the full dither pattern library, previews, density,
scale, foreground/background choices, favorites, pen/bucket modes and gradient
engine. Select the existing dither icon or press T to show the controls beside
the title. Size and Opacity controls affect the dither brush.
Gradient settings open in a movable, resizable window; drag its title, use
arrows to move, or Alt+arrows to resize. Position and size save in this browser.
Student dithering preferences are independent of Testing version. Lesson 2.2 keeps
its regular dither brush and its existing lesson toolbar.

Lines, rectangles and circles in both editors now have a **Dither** toggle
beside the title. Rectangles and circles offer **Outline**, **Fill** or **Both**.
Use the same patterns, density, scale, color modes, favorites and gradients;
Size controls line/outline width. The preview follows the drag and Shift still
constrains the shape. Primary-only gaps leave existing artwork intact, and
right-click reverses the colors. Each tool remembers its toggle and area in
that editor, using the same preference fallback. Undo/Redo captures the original
pattern, colors, opacity and gradient; changing settings later cannot change
an earlier shape. Turn Dither off to use the ordinary drawing tool again.

The dither pattern button opens a large browser in **both editor views**, with
all 273 existing presets arranged into texture families. Filter by family or
Favorites, or search by name. Hover or focus a tile to inspect a 64×64-pixel live
sample; clicking the tile applies the pattern. Each tile has its own star, so
saving a favorite does not change the selected pattern or close the browser.
Favorites remain saved in the same independent browser preferences as before.

The preview's density slider and percentage field update the existing adjustable
ordered-dot mode and its brush preview while the browser stays open. Selecting a
preset returns to that pattern's texture. Pixel scale updates the preview and
brush together. Escape or × closes the browser; arrow keys move between pattern
cards, with Up/Down following grid rows. Smaller screens keep the preview and
controls in a scrollable side panel.

Press **T** to draw shapes directly in Dither. Beside the pen and bucket,
choose the circle outline, rectangle outline or line. Drag to preview and
release to draw. Hold **Shift** while dragging diagonally for a true circle
or square. Size sets the width. The outline preserves existing pixels inside
the shape, even if a separate shape tool is set to Fill or Both.
These controls are also available in Lesson 2.3.

Click **Gradient off** to enable the gradient and **Gradient on** to switch
back to the selected pattern or density. **Turn off gradient** in the panel
does the same. The arrow shows or hides settings while keeping the gradient
active. Turning it off preserves stops and direction. If the editor switched
the pen to the bucket automatically, the pen returns unless you picked a
different drawing mode.

## Shortcuts and layout previews

In both versions, find Edge Dither, Quick Dither and Layouts below the file
controls on the far right. The square fading block opens Edge Dither. The
square ruler opens Layouts. The guide visibility button sits beside Preview,
directly under the minus button in Testing.

Hover over a button to see its controls and current key. Press **?** to change
a shortcut under **Drawing helpers** in Student or **Studios and helpers**
in Testing.

| Hold Shift and press | Both versions |
| --- | --- |
| E | Preview Edge Dither |
| Q | Apply Quick Dither immediately (4×4 Bayer, 8 px) |
| L | Open Layouts |
| G | Hide or show the guide layers |
| H | Open Palette Helper |
| D | Turn the current frame 45° counterclockwise |
| R | Turn the current frame 90° counterclockwise |

| Hold Shift and press | Testing version only |
| --- | --- |
| P | Open Puppet Studio |
| F | Open Particle Studio for effects |
| T | Open Tile Studio |
| A | Open Asset Library |
| S | Save as asset |

In Layouts, select a guide and drag a yellow handle or an edge. Drag a corner
to change both dimensions. Golden Ratio keeps its proportions. Drag inside a
shape to move it, or drag individual grid lines. Straight lines resize from
either end. Use **Undo edit** to step back before choosing **Create layers**.
The handles only appear in the preview. Hide guide layers before exporting.

While Layouts is open, use **X** for Crosshair, **F** for Frame, **E** for
Ellipse, **D** for Diagonals, **G** for Grid, **T** for Thirds and **R** for
Golden Ratio. Hold **Shift** with a guide key to add a copy. **H**, **V**
and **L** add horizontal, vertical and drawn lines. **Ctrl/Cmd+Z** undoes
a preview edit.

Within Edge Dither, **1** and **2** arm the two eyedroppers. **G** opens the
custom gradient, **S** adds a stop and **3** samples a color for that stop.
**Escape** cancels sampling. **R**, **O** and **E** switch between the
result, original artwork and edge map.


## Record a time lapse

Click **Time lapse** at the top right in Student or Testing. On a small screen,
look for the red circle. **Take snapshot** captures the current frame with all
visible layers, opacity and effects. For a starting picture, take one before
you click **Start recording**. The panel closes so you can draw.

By default, each edit takes a snapshot. Set the interval to 5 to capture
every fifth edit instead. Undo and redo count as edits. Identical consecutive
images are skipped. Switching editor tabs keeps the same recording and interval.
Open the red **Recording** button to stop, play, scrub, or change playback speed.
Playback speed also sets GIF speed and leaves the project's frame rate alone.

Download before refreshing or closing the browser tab. The recording stays in
memory, separate from your .piskel file and undo history. GIFs use white behind
transparent pixels. **Download PNGs** saves a ZIP with full transparency,
numbered images and an _index.txt file in the original Record folder layout.
Opening a different drawing, resizing the canvas or reaching 5,000 snapshots
or 64 MiB of pixels stops recording. Download and clear the sequence to start
another. Clearing snapshots leaves the drawing alone.

Adapted from Michael Springer's [Aseprite Record](https://github.com/sprngr/aseprite-record)
under its [MIT license](public/aseprite-record-LICENSE.txt).

## Animation Helper in Testing

Click the squished gold ball in **Tools**. Use **Select** in the top bar to
brush over one or more parts of your drawing. **Deselect** removes pixels
from the selection. **Clear** clears the selection and keeps the artwork.
You can also start with a rectangle, lasso or connected selection before
clicking the ball.

Choose an effect in the top bar, then drag from the selection.

- **Squish** compresses the selection vertically and spreads it sideways
  while keeping its bottom edge in place.
- **Stretch** lengthens the selection along the drag and narrows it across
  that direction.
- **Smear** pulls streaks of the selected colors behind the artwork. The
  drag sets the length and direction. Variation changes the relative lengths.
- **Afterimage** makes one to five fading copies. Set the spacing in pixels
  and choose each copy's color, nearest first. Drag to aim the copies.

Release to apply or press Escape during an effect drag to cancel. Undo
reverses one effect at a time. Effects edit only the current frame and layer.
They preserve other painted pixels and clip at the canvas edges. For the
most room, keep your character on a separate layer above the background.
