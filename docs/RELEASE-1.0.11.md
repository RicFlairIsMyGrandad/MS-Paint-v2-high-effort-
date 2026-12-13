# PaintPlus 1.0.11

## Editing

- Resized AI cutouts keep soft edges. Previously, a keyed layer looked transparent in the preview while its backing canvas still contained solid Color 2 pixels. Committing with source-over mixed those pixels into the edge. The mixed colour no longer matched the exact key. PaintPlus now clears keyed pixels before compositing. When a floating AI cutout would be flattened onto unkeyed paper, confirmation places it on a separate Cutout layer so the background can still change.
- Switching layer rows finishes the previous selection. Ctrl-click layers and use Group / Ungroup above the list. Double-click the group heading to rename it. Project files retain the group name and editable objects.
- Transparent selection applies Color 2 to new library images, drops and pastes immediately. Other pixels retain their alpha. Paste expansion accounts for the visible canvas origin and preserves existing transparent pixels.
- The dotted canvas resize preview leaves the document in place until release.
- The wand traces disconnected regions and holes. Drag inside the mask to move it. Shift adds, Alt subtracts and Shift+Alt intersects. Open the wand gear for Sample all layers. Tolerance has a three-digit field and step buttons.

## Home and Text

- The third palette row has ten custom slots. Below them, Off-white uses RGB 254/254/254, Chr Key uses RGB 24/71/241, and Transp selects transparent paint. Each choice supports primary and secondary clicks.

- The Home ribbon has direct flips and quarter turns, a Shapes dropdown, contextual shape options, width steps and a top-right Settings gear for rulers, gridlines and status. Clipboard shortcuts and context actions remain available. Click a palette swatch for Color 1 or right-click for Color 2.
- Use **+** beside Shapes to pin two shapes in an optional fourth column. Line and Rectangle are the initial choices. Reopen the picker to change them or remove the column. PaintPlus remembers the pair and whether the column is shown.
- The red, blue and green Abc icon uses the original Mouse writing atlas. The tool and the supplied handwriting sheets remain intact.
- Font names preview in their own faces. Choose Aa to type a larger sample. Font size buttons follow the list of presets. Direct typing accepts intermediate sizes.
- Speech bubble, Shadow, Transparent and White sit together. Flip tail mirrors the attachment and tip. Text selection and caret rendering use the measured rows and runs used to draw the text.

## Files

- Startup waits for the editor to be ready before opening a supplied PNG or project. Setup registers PaintPlus for PNG Open With without taking over the default image viewer.
- Opening or dropping an image supplies its base name. Quick Save shows the extension and keeps the filename field compact. Blue Save numbers collisions. Red Replace overwrites the named file in the chosen output folder. Asset browsing remembers a separate folder.
- The Windows binaries are unsigned. See TESTING.md for release evidence and LIMITATIONS.md for platform and editing limitations.
