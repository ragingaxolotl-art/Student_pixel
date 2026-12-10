# Palette Helper

In **Normal Piskel**, **Our version**, and **Lesson 2.2**, click the three equal
light-to-dark rectangles next to the eyedropper. Palette Helper opens as a nonmodal window, so you can keep
painting. Its title bar moves the window, the lower-right grip resizes it,
and −/+ collapses or expands it. Arrow keys move the focused title bar or resize
grip by 10 pixels; Shift changes the step to 40. Escape cancels an active drag
or closes the helper. The window stays within the viewport. Each editor has its own live helper window; switching editor tabs hides the
inactive editor’s window. In Lesson 2.2 it opens below the lesson header.

## Generate colors

Set **Shadow**, **Base**, and **Highlight**, including their opacity percentages.
FG/BG buttons copy the current foreground/background into an anchor. On the first
opening the base uses the current foreground. Later openings restore your saved
controls. Choosing a swatch does not silently change the anchors.

The six ramps are:

- **Custom shade:** shadow → base → highlight, retaining an exact base entry for
  both even and odd counts. The endpoint checkboxes affect this ramp only.
- **Lightness:** black → base → white in HSL, retaining hue and saturation.
- **Value:** zero brightness → base → full brightness in HSV.
- **Saturation:** gray → base → full saturation in HSV.
- **Soft hue:** hue variations on either side of the base, with a 1–180° spread.
- **Hue wheel:** a complete hue cycle with its own 3–32 color count.

Hue changes cannot make a black or gray base colorful by themselves. Choose a
chromatic base to see those variations.

Choose **OKLab**, **RGB**, **Linear RGB**, **HSV**, or **HSL** for Custom shade.
OKLab is the default. HSV/HSL enable shortest, longest, increasing-hue and
decreasing-hue routes. Achromatic endpoints borrow the chromatic endpoint's
hue. Eleven monotonic curves control ramp spacing without overshoot.

The fixed **Live preview** chooser displays any ramp while the main controls
scroll. Advanced controls affect Custom shade: color/opacity reach, optional
HSV/HSL saturation and light corrections, and separate saturation, light and
opacity curves. Natural correction preserves the selected interpolation.
Reducing a reach intentionally stops short of the corresponding endpoint.
**Reset palette**, in the title bar, restores the starting Shadow, Base and
Highlight colors, six colors per ramp, and the default controls. It selects
Custom shade for the live preview and saved-ramp selection, and clears the
current preset selection. The reset is remembered after reopening the helper.
Saved palettes and presets, the save destination/name, drawing colors, artwork
and window placement are preserved. **Reset controls**, under Advanced shade
controls, resets the controls while retaining the three chosen anchor colors.

## Pick, save and export

Click a color for foreground. Right-click or Shift-click selects background.
The selected CSS color is shown in a copyable field. These actions and changes
to the helper leave pixels, frames, layers and project history untouched.

Check the ramps you want to combine. **New palette** and a name create a saved
palette. Choosing a saved palette changes the action to **Append selected ramps**.
Append retains its name, existing order and duplicate entries, adding only new
colors. Current colors is dynamic and is never offered as an append destination.
The 256-color limit is checked before changing a palette; overflowing saves are
rejected without truncation. **Add color** uses the currently picked swatch.

**Export PNG** downloads the selected ramps as 12×12-pixel swatches with opacity.
**Export GPL** downloads an RGB palette; GPL does not represent opacity.
Existing palette management remains available from the pencil button.

## Presets and storage

Presets include four starting points and up to 20 named saved presets. Saving an
existing name updates that preset. Custom presets include anchor colors,
interpolation/correction controls, counts and checked ramps. Preset names are
text, not HTML.

Controls, checked ramps, named presets and window geometry use the existing
preference storage fallback. Palette saves use the existing palette database
fallback. Confirmation is shown after the save result is known. If both storage
methods fail, the helper accurately reports session-only data and still permits
PNG/GPL export. Existing palettes, artwork, backups and preferences are not
cleared to make room.

## References

The feature reference is Chaonic's [Palette Helper for Aseprite](https://chaonic.itch.io/aseprite-palette-helper),
including the user-supplied 1.3.2 archive. This is a native Piskel implementation;
the Aseprite Lua script is not bundled or executed. It does not claim exact
color-output parity or implement every option in the separate 2.0 release.

OKLab uses the published matrices from Björn Ottosson's
[OKLab article](https://bottosson.github.io/posts/oklab/), whose conversion code
is offered in the public domain. Out-of-gamut colors are brought into sRGB by
reducing chroma while retaining OKLab lightness and hue. The toolbar icon is an
original SVG following the requested three decreasing-value rectangles.
