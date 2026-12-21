# Student_pixel

A browser pixel-art editor based on [Piskel](https://github.com/piskelapp/piskel), with a horizontal frame strip and compact layers along the bottom, nested layer groups, editable layer effects, corrected 45-degree rotation, and Puppet Studio.

**Website:** https://ragingaxolotl-art.github.io/Student_pixel/

Both versions include Edge Dither, Quick Dither, Layouts and the guide toggle. Switch to **Testing version** for Puppet Studio, Particle Studio, Tile Studio and the Asset Library.

Use the top **Student version** and **Testing version** tabs to switch between the original editor and the enhanced bottom-layout editor. Both views share the current drawing. Artwork, layers, animation, colors, selected cel and editable studio/FX data carry across when switching; your last selected tab is remembered. For an unnamed drawing, **Save as .piskel** and GIF **Download** ask for a name and version and preview the filename, such as `Knight-v2.gif`. Named drawings download immediately using the last version (default: 1). Shift-click the same button to choose a different version. Cancel leaves the project untouched. See [editor tabs and downloads](EDITOR-VERSIONS.md).

Drag the three-line handle on any panel to a highlighted edge, or click it for **Dock left / right / top / bottom**. Tools, Preview, Frames, Layers, Transform, Palettes, layer options and Dither gradient all support every edge. Preview stays pinned beside scrolling side panels; frames scroll vertically in a sidebar. Horizontal docks wrap smaller panels and scroll when full. Tools becomes a horizontal strip when placed above or below the canvas. Click a handle for placement buttons and **Reset layout**, or focus it and use Left/Right to dock, Up/Down to reorder, and Alt+arrows to choose any edge. Escape cancels a drag. Layout preferences save in this browser; narrow windows share one side column and restore the wider arrangement when there is room again.

In both editors, Tools starts in two columns on the left. Drag the gold grip on its right edge to change the width independently of the right panels. Double-click the grip to restore the 100 px width. Testing keeps the two sides separate down to a window width of 640 px.

Choose **Dock below Tools** from another panel’s handle menu to share the toolbar’s side column. Drag the bottom edge of Tools to adjust its height. **Use full-height Tools column** in the Tools menu restores a separate toolbar. This placement is saved with the workspace.

You can also drag a panel to the highlighted **Below Tools** area. Frames and Layers can share a center bar: drag Layers to **Beside Frames**, drag Frames to **Beside Layers**, or choose **Place beside Frames / Layers** in either panel’s handle menu. Drag the gold divider to adjust their widths. Choose **Stack Frames and Layers** to return to separate rows. The placement and split width save in this browser.

Preferences and panel layouts keep using their existing saved keys. If standard browser storage is full or blocked, new saves use an IndexedDB fallback and restore before the editor opens. Existing artwork, palettes and backups are not cleared or bulk migrated. A brief confirmation replaces the old persistent storage warning when fallback saves succeed; if both storage methods fail, the message accurately says settings last for this visit. Both editor views retain their own preference namespace.

Each panel header has a chevron to collapse or expand it. The header stays accessible; sizes and unfinished settings are retained, and collapse states save with the workspace. The Frames resize edge remains available while collapsed: drag outward to open and size the panel in one gesture. Escape cancels and restores its previous collapsed state and size. Tools collapses to a narrow full-height rail. **Reset layout** reopens all panels. The toolbar extends to the bottom; Frames and Layers stay between the sidebars.

Resize panels with the small gold grips: tool and side-column widths, frame and layer heights, layer width, Preview, Transform, Palettes, and layer options. Sizes save independently of placement. The handles follow panels moved to another edge. Layer and visibility clicks keep the workspace still. Drag a layer's three-line handle onto a group's middle to nest it, or to a row edge to reorder. Shift-click **+** below Layers to duplicate a layer or a whole nested group.

Primary and secondary tool colors commit typed values with Enter or by clicking outside the picker. Reopening retains the selected color and opacity. Choosing a hue or color-plane point from a transparent swatch restores visible color; the alpha slider and transparent chip still set transparency.

Select **Rectangle** or **Ellipse** for title-bar Outline and Fill colors and border width. Fill starts transparent. Choosing a fill color fills the shape automatically; transparent turns it off. Set Outline transparent for a fill-only shape. See [shape options](SHAPE-OPTIONS.md).

The existing Dither tool opens compact Pattern, Density, Scale and Colors controls beside the project title. Move Density to override the selected pattern with adjustable ordered dithering from 0–100%; its gold label shows when active. Choosing a pattern returns to pattern mode. Its scrollable picker contains 273 separate visual patterns and density steps. The thumbnail and brush share the same sampler at 1, 2 and 4 pixel scales.

Use the **pen** and **bucket** icons beside those controls to brush a dither or fill one connected region. **Gradient** opens a movable panel with a live sample, eight directions, 2/4/8 dither matrices, and two to eight editable color stops with individual opacity. Gradient fills fit the clicked region's bounds; right-click reverses them. Picking a pattern or adjusting Density switches back to patterned fills. Undo restores an entire bucket fill in one step, and Redo keeps its original settings.

Click the **star** beside Pattern to add or remove that pattern from **Favorites**. The separate Favorites dropdown recalls saved patterns and switches back from Density or Gradient mode. Favorite patterns save in this browser.

Brush size presets, an exact pixel size, and **Paint opacity** now appear at the top for painting tools. Narrow windows use compact option menus. Size, opacity, dither mode, gradient settings, and panel placement save in this browser. Paint opacity also works when painting masks.

All three selection tools (rectangle, lasso and connected shape) share one selection. Hold **Shift** while selecting to add an area; **Control** while clicking/dragging removes that area from the selection. Command also subtracts on Mac. These gestures change the selection mask without erasing pixels. Drag inside it normally to move the mask, or **Alt/Option-drag** to move its pixels; moving pixels is one Undo step. Switching selectors keeps the mask.

**Command-Shift-J** on Mac / **Control-Shift-J** on Windows lifts selected pixels from the current frame into a **new layer** directly above the source, in the same group. Other frames remain intact and the new layer is blank on those frames. Pixel colors and partial opacity are preserved; the new layer inherits the source layer's opacity. Undo restores the pixels and removes the new layer in one step. The shortcut is listed and editable in the keyboard shortcut menu. Locked/hidden artwork and empty selections cannot be lifted.

FX supports **Effect only (hide source artwork)** for color blends, soft **Feather** edges, and painted opacity masks on layers and nested groups. Source paint can affect only the target below without showing its own overhang. See [FX and masks](FX-MASKS.md) for painting, toggling, and editing these effects.

Puppet Studio supports manually mapped layered characters, custom joints, pose markers, walking guides, editable joint motion paths, and locks saved independently with each pose. Shoulder/pelvis connectors carry attached limbs with the body while allowing independent bending. Add joints inside solid segments, or explicitly split a segment with hinge or flexible bending. Clear joints starts over without changing artwork. The source layer stack controls artwork order, independently of the skeleton. Lock/unlock records the current marker; different markers that shared a pose stay independent. See [the studio guide](PUPPET-STUDIO.md). Setup/Pose stages, direct artwork selection, on-canvas Move/Rotate/Scale/Shear handles, joint-to-joint connections, position-preserving disconnection, optional Auto-key and saved preview focus/guide styling are described in [animator controls](ANIMATOR-CONTROLS.md).

Drawings can be saved in the browser or downloaded as `.piskel` files. Browser saves belong to that browser/device. Moving artwork from the desktop test editor requires exporting and importing its `.piskel` file.

Open **Palette Helper** using the three light-to-dark rectangles next to the eyedropper in **Student version**, **Testing version**, and **Lesson 2.2**. Generate Custom shade, Lightness, Value, Saturation, Soft hue and Hue wheel ramps with editable shadow/base/highlight colors and opacity, 3–32 colors, five interpolation spaces and eleven easing curves. A pinned live preview stays visible while settings scroll. Pick foreground/background colors from the ramps, save named presets, create or append palettes, or export PNG/GPL swatches. The window moves, resizes and collapses; controls and presets use the preference fallback. See [Palette Helper](PALETTE-HELPER.md).

Palettes remain creatable and selectable when local storage is full. A browser-database fallback preserves them across reloads; if that storage is also unavailable, the palette remains available for the session with an export reminder. Existing stored data is retained.

Full browser storage or damaged preferences no longer prevent the tools and canvas from loading. The editor keeps usable preferences in memory and displays a notice when they cannot be saved. Existing stored data stays intact; **Save as .piskel** can still download the project.

Open **Particle Studio** with the sparkle icon in **Studios**, on the far right. Drag the studio title bar to move its window and the bottom-right grip to resize it; both are remembered in this browser. Move emitters, draw/edit paths, add position keys, adjust timing and particle properties, or start with fire, smoke, rain, snow, sparks, fountain, magic or embers. **Save effect** keeps editable settings in the project; **Generate frames** adds a locked Particle FX layer while preserving the artwork. Effects support local undo/redo and JSON import/export. The Studio icons stay on the far right when other panels move.

## Develop and verify

Use Node.js 24 and npm:

```sh
npm ci
npm run lint
npm run build
npm run test:pages
```

The Pages tests run against the built editor under `/Student_pixel/`, checking asset loading, draggable panels, the bottom layout, rotation, per-pose locks, whole-group duplication, layer order, connectors, joint splitting, every dither pattern, adjustable panels, and Particle Studio's controls, saved settings, paths and generated output. Install the test browser with `npx playwright install chromium` when needed. `npm run unit-tests` runs the geometry, particle simulation and editor unit suite using Puppeteer's Chrome.

`npm run preview:pages` serves the production build at http://127.0.0.1:8772/Student_pixel/.

## Publish

In repository Settings → Pages, choose **GitHub Actions** as the deployment source. The **Deploy Student_pixel** workflow checks and builds each push to `main`, runs browser smoke tests, then publishes only `dest/prod`. It can also be run manually from Actions. Changes in pull requests are checked without publishing.

The public repository contains editor code, its icons and vendor libraries, and synthetic tests. Personal artwork, GLB models, private test fixtures, screenshots and local exports are excluded.

## License and attribution

Piskel was created by Julian Descottes and its contributors. Original code is available under the [Apache License 2.0](LICENSE). Existing third-party notices in bundled libraries are retained. This modified version adds the layout, layer, rotation and rigging features described above; it is not an official Piskel release.
