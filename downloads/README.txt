# PaintPlus

A local Windows Paint-style editor with layers, assets, editable shapes and text,
and offline background removal.

**[Download PaintPlus 1.0.14 Setup for Windows](https://github.com/RicFlairIsMyGrandad/MS-Paint-v2-high-effort-/raw/refs/heads/main/downloads/PaintPlus-Setup-1.0.14-x64.exe)**

[Portable EXE](https://github.com/RicFlairIsMyGrandad/MS-Paint-v2-high-effort-/raw/refs/heads/main/downloads/PaintPlus-Portable-1.0.14-x64.exe) · [Complete source ZIP](https://github.com/RicFlairIsMyGrandad/MS-Paint-v2-high-effort-/raw/refs/heads/main/downloads/PaintPlus-Source-1.0.14.zip) · [Full source as TXT](https://github.com/RicFlairIsMyGrandad/MS-Paint-v2-high-effort-/raw/refs/heads/main/downloads/PaintPlus-Full-Source.txt)

![Font list and narrow Layers panel in PaintPlus for Windows](docs/screenshots/packaged-windows-compact.png)

[Shape shortcut picker](docs/screenshots/shape-picker.png) · [What's new in 1.0.14](docs/RELEASE-1.0.14.md)

![Left and right speech tails drawn in PaintPlus](docs/screenshots/mirrored-tails.png)

## Install

1. Save your work and close all PaintPlus windows. If the old installer shows
   **Error opening file for writing**, choose **Abort**. Skipping a file with
   **Ignore** can leave an incomplete installation.
2. Run **PaintPlus-Setup-1.0.14-x64.exe** on 64-bit Windows 10 or 11.
   Choose the existing installation folder when upgrading. The executable is
   unsigned. You can compare the download with the SHA-256 checksum below.
3. If Setup reports a locked file, close all PaintPlus windows and select **Retry**.
   If the message persists, select **Cancel**, restart Windows and run Setup again
   before opening PaintPlus.
4. Open PaintPlus from the desktop or Start menu shortcut.

The portable EXE runs without installation. Both downloads include the AI model
and runtime. There are no model downloads, online AI calls or telemetry. Uninstall
preserves projects, source assets and user preferences.

Version 1.0.14 includes the earlier blank-window startup fixes: software rendering
on Windows, ASAR-aware resource loading, correct script/WASM types, a visible
startup error screen and diagnostics at `%APPDATA%\PaintPlus\startup.log`.
The [Windows installation and file-opening checks](docs/TESTING.md) passed on Windows Server 2022 and 2025 using the exact installer above.

Installer SHA-256 `136812ec246a85ea5727fbbadc2c1167d350e7e851335bc8563b9d5c74eeb186`

## Editing

- Home puts the two selection tools and Text above four direct transforms. The gear next to Help opens Settings, including Rulers and Status bar.
- Choose **Aa** to preview typed text. Use the minus and plus buttons beside font size to step through presets. **Flip tail** mirrors the entire curve and tip. Click a font to apply it and keep typing. The wheel scrolls the open font list from anywhere in PaintPlus. Typing dismisses the list and inserts the letter in the current text box. Press Enter after typing a custom size. Dragging a box handle hides the caret until the next click inside or keystroke.
- Drag the left edge of Layers to change its width. Double-click to reset. At narrow widths the buttons stack in two rows of three. Scroll over the shortcut list to see all ten entries.
- The Shapes dropdown sits below the six tools. Its first row ends with both pointing hands. Click **+** beside Shapes to add two one-click shortcuts. Click a slot, choose its icon in the gallery, then choose the other icon and click Add column. Outline and Fill appear after Quick Save. Use **+** again to change them or remove the column.
- Zoom uses only Paint's eleven fixed levels (12.5% through 800%). Image pixels
  stay sharp and selection handles keep a constant screen size. Top and side rulers
  align with canvas pixels at every level and while scrolling.
- New images start at 731 × 411 pixels. Round brush tips are antialiased without repeated stamp buildup or extra endpoint rows. The eraser cursor previews Color 2 in a square of the chosen pixel size with a thin black outline.
- Draw a shape, then move/resize/rotate it or change its outline/fill. Ctrl+Numpad
  Plus/Minus changes the current stroke width by one pixel. Each tool remembers
  its own size; width changes do not add undo steps. Enter commits the shape.
- Drag a text box and type directly on the canvas. The Text ribbon controls
  formatting, line spacing, independent horizontal/vertical bubble padding and
  an optional rounded speech bubble. Choose Transparent or White (RGB 254/255/255). Text-colour changes preserve the fill. Select
  words to change their font, point size, colour and style independently; Ctrl+A
  in the box formats all text. Font favorites stay pinned. Seven font families, including the original Grade Wobble approximation, are
  bundled alongside the fonts installed on your computer. Finished
  text can be resized and edited while selected. The Text ribbon opens after creating a box; outside confirmation keeps Text selected for the next drag. Bubble outlines retain their creation colour. New bubbles have smaller tails: use
  the Text ribbon sliders for width and attachment position, then drag the blue
  diamond to aim the tip. Corners and the optional grey shadow retain their pixel sizes. Font size has a
  dropdown and supports typing custom values. Ctrl+Enter ends typing; Enter or
  clicking outside confirms the selection as raster pixels. Save a project
  before confirmation to keep text editable.
- The wand is in the tool grid beside Fill.
  Choosing a tool confirms/deselects the current area; scrollbars and scrolling
  retain it. The colour picker returns to the previous tool after sampling. **8** toggles exact
  Color-2 transparency. Ctrl+A still selects all. Default Paint behavior commits
  a pixel selection when you click outside; Settings also offers persistent mode.
  Every selection has resize/rotate handles; no separate Move tool is needed.
  Right-click offers Cut, Copy, Delete and Cut into new layer. The new layer
  retains the cut content's position. In keyed mode its paper is Color 2;
  in alpha mode the new layer is transparent. Upper layers reveal lower layers
  according to the transparency toggle. A lifted upper-layer area leaves real
  transparency in alpha mode; the bottom canvas and keyed mode use Color 2. Deleting or cutting a floating area
  preserves whatever is painted behind its destination. Selecting and unchanged
  deselection do not create undo actions, clear redo or dirty a saved project. Outside drags confirm the current selection and begin another using the same tool.
  Shift-drag or Shift-arrow stamps a trail; arrows move one pixel per press.
- The Brush picture selects round or the last brush used. The lower arrow opens
  brush choices. Size shows the current width. Right-drag uses Color 2; right-click
  a palette swatch sets Color 2.
- Photo resizing uses original-source Lanczos filtering in the preview and output. Nearest neighbour remains available for pixel art. A scrolled paste starts at the visible canvas corner.
- Shift-click layer rows to select a range, or Ctrl-click individual layers, then
  choose Group (Ctrl+G). Double-click the group header to rename it. Painted pixels and inserted objects move together. Grey
  group headers activate all members; indented child rows activate individual
  layers. Clicking a layer or group does not pre-select canvas content and keeps
  your current tool selected. After choosing a group header, choose Select or Free-form Select to
  select the same canvas region on every visible, unlocked member. Move, resize,
  rotate, flip, cut, copy and delete apply to every selected region. Brush, pencil,
  eraser and fill also link across members with one undo step. New objects go
  on the active layer, and visibility/naming/locking remain individual properties.
  Ungroup with the adjacent button or Ctrl+Shift+G. Stack order is preserved.
- Shapes also includes **Pointing hand line** and **Pointing hand curve**. Drag the
  shaft; curves accept two bend drags or Enter to finish early. The black hand follows
  the endpoint direction. **Hand-drawn wobble** makes the shaft less straight.
- Edit Colors uses the classic two-pane layout with 48 basic swatches, 16
  saved custom slots, hue/saturation and luminance controls, and synchronized
  RGB/HSL fields. The luminance ramp and arrow both drag. The bottom ribbon
  row has ten session-only slots (empty RGB 244/245/247 with an X).
  Beneath it, Off-white is RGB 254/254/254, Chr Key is RGB 24/71/241, and Transp is transparent paint.
  Click a blank slot to define it. OK applies and saves the colour to the ribbon;
  Add to Custom Colors saves both dialog and ribbon slots. The ribbon slots
  reset on restart; the dialog's separate sixteen custom slots remain saved. Cancel preserves the current paint colour.
- Click/right-click the checkerboard swatch for transparent Color 1/2. Brush,
  pencil, eraser and fill remove real alpha, including on the bottom canvas.
  Selecting transparent Color 2 disables its old RGB layer key. Settings chooses
  alpha-preserving PNG/WebP exports or a white matte; projects retain original RGBA.
- Magic wand offers tolerance 0–255, contiguous/all matches, active/all-layer
  sampling and keyboard modifiers. Open the wand gear to sample all layers. Its options appear only after selecting
  an area, at the far right of Home; earlier groups retain their positions and
  tolerance displays all three digits. Changing tolerance recalculates the last click until the selection is moved or transformed. Hold the step buttons to repeat. Shift adds, Alt subtracts, Shift+Alt
  intersects; Invert is in its options. Move/resize/rotate or Delete masked pixels
  while preserving holes and destination pixels. Ctrl+A selects the whole canvas
  with the wand; Ctrl+D deselects and Ctrl+Shift+D duplicates.
- Edit Shortcuts configures independent normal and Shift+number banks. Hold Shift
  to preview the second bank. Default Shift+0/1 flips, Shift+2/3 rotates 90° and
  Shift+4 toggles asset layers. Both banks accept these actions and tools. Number
  actions stay inactive while typing.
- Choose **Mouse writing** on Home (scroll the ribbon right on small windows),
  then draw a typing box. Your submitted
  mouse-drawn PNGs are already bundled: 95 characters with three variants each.
  Its Lettering ribbon offers size/colour, negative or positive letter spacing,
  word spacing, line gap and a maximum upward offset X. **Shuffle** changes both
  the letter variants and their 0–X offsets; choices stay fixed while editing
  and saving. Shuffle has its own Undo/Redo. Native pixels are retained without
  outline fitting or smoothing; enlargement uses nearest-neighbour sampling.
  Save an editable project while the box is still editable to retain its text,
  samples and choices. Load sheets can replace/add local character sets.
  [Lettering screenshot](downloads/PaintPlus-Lettering.png) and
  [format/usage details](docs/handwriting/Mouse-Lettering.md) are included.
- Choose **Grade Wobble** in the Text font list for the original first handwriting
  approximation. Upper/lower case, digits, punctuation, size and colour work.
  [Installable TTF](downloads/Grade-Wobble.ttf), [specimen](downloads/Grade-Wobble-Specimen.pdf)
  and [PDF character template](downloads/Handwriting-Template.pdf) are included.
  For rough mouse-drawn lettering, use the newer [native-pixel PNG template pack](downloads/handwriting-png/Mouse-Lettering-PNG-Pack.zip)
  and [filled example](downloads/handwriting-png/02-Lowercase-EXAMPLE.png).
  Draw in MS Paint at 100%, keep the original dimensions and rough edges, and
  save as PNG; no high-resolution scan or polishing is needed. The older
  outline font remains an approximation; Mouse writing separately uses your
  actual completed pixel samples.
- Exact 90/180/270-degree rotations preserve hard pixels and alpha, without
  accumulating position drift. Arbitrary-angle rotation can use smoothing.
- Above the asset-layer toggle, check **Use Color 2 as transparency** for exact
  secondary-colour keying or uncheck it for normal alpha transparency. Projects
  save the mode; older projects keep their keyed appearance. The bottom paper
  canvas erases to Color 2; alpha-mode upper layers erase to transparency.
  Double-click a layer name or right-click → Rename layer to edit it in place.
  Double-click a group heading to rename it in place. Enter saves and Escape cancels. Eye double-click does not rename. Visibility stays outside undo/redo.
- Ribbon Width/Height + Apply changes canvas boundaries without stretching.
  These fields keep your typed values when dragging canvas edge/corner handles,
  undoing or refreshing the UI. The bottom status readout shows actual dimensions.
  Larger pastes grow the canvas by default; Settings can retain its dimensions.
- A layer's bin or Delete after clicking its row removes it immediately. Ctrl+Z
  restores it. Locked layers must be unlocked first. Ctrl+Z/Y affects document
  history even when the filename field has focus.
- Double-click an asset to insert it at its original size and (0,0). Drag the
  Assets panel's right edge and folder/thumbnail divider to change proportions.
  Use Library options or right-click a category to manage indexed folders;
  unused per-folder gears have been removed.
  Originals are preserved. Library removals do not affect inserted project objects.
- AI Remove Background runs the bundled U2NetP model locally on CPU. The refinement
  panel allows canvas zoom, recoverable threshold adjustment, hard edges and
  adjustable softness. Resized cutouts use area coverage on reduction and linear interpolation on enlargement. Binary masks retain hard edges. Confirmation keeps the cutout on a separate layer.
  Complex subjects may still need manual cleanup.
- Opening a PNG from Windows uses its file name and folder for the session. In Settings, dropped images have independent name and folder options. The name is enabled by default. The folder is opt-in. Restart to return to the saved output folder.
- Quick Save remembers its output folder independently of asset imports. Blue Save numbers filename collisions. Red Replace overwrites the named file in that folder. PNG/WebP follow the transparency export setting; JPEG/BMP use a white matte.
  Copy preserves original selected colors and uses Color 2 to matte genuine alpha
  for applications such as MS Paint. Save **.paintplus** for editable layers,
  source images, text, shape geometry and groups.

[Release notes and editing changes](docs/RELEASE-1.0.14.md) ·
[Known limitations](docs/LIMITATIONS.md) · [Test evidence](docs/TESTING.md)

The toolbar icons are original refined SVGs and the painters palette logo is generated
artwork. Cursors follow the supplied Paint references; Microsoft binary resource
files, GDI text pixels and every brush variant are not claimed identical. Other
remaining differences are listed explicitly in the limitations document.

## Development

Use Node.js 22.12+ or 24. See [BUILD.md](docs/BUILD.md) for cloud setup, native tests
and installer construction.

```sh
npm ci
npm run dev
npm test
npm run test:ui
npm run package:win
```

The source downloads include application code, tests, original demo artwork,
model, build tools and packaging instructions. The TXT contains every UTF-8 source
file verbatim and indexes binary assets provided in the ZIP.
