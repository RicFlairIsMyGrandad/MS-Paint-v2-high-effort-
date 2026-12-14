# PaintPlus 1.0.12

## AI cutouts

Shrinking a hard mask with the previous photo filter could add faint, disconnected pixels beyond the silhouette. Those pixels were present in the resize result and became easier to see against a different background. Confirming over opaque paint could also mix edge colours permanently into that paint.

PaintPlus now measures how much of each output pixel the subject covers when shrinking an AI cutout. Hard masks stay binary. Soft masks keep fractional alpha. Enlargements use linear interpolation before the same hard or soft decision. An explicit nearest-neighbour choice still works. Confirmation puts the cutout on its own transparent layer so the background can change independently. Ordinary photos retain Lanczos filtering.

## Text and speech bubbles

- **Flip tail** mirrors both sides of the curve and the tip. Text stays readable and the bubble body stays in place, including when a dragged tip extends past the box.
- Picking a font returns typing focus to the canvas. Type a custom size and press Enter to return to the text. Font and size changes at the cursor carry through a new line. Clicking existing text adopts its formatting.
- Mouse placement, dragging a text selection and vertical arrow navigation use the rows and measurements drawn on the canvas. Moving or resizing hides the caret until you click inside or type again.

## Faster editing

- Double-click a group heading to edit its name in place. Enter or clicking away saves the name. Escape cancels.
- Hold a minus or plus button for about half a second to start repeating. This works with width, zoom, tolerance, font presets and speech controls.
- Change wand tolerance to recalculate the last click before moving or transforming the selection. Earlier areas in a combined selection are retained. The gear lists each modifier on its own line.
- Open **+** beside Shapes, choose Top or Bottom, then click the icon in the same seven-column gallery as Shapes. Choosing an icon already assigned to the other slot swaps the pair. Outline and Fill now appear to the right of Quick Save.

## Quick Save

Opening a PNG from Windows sets the file name and uses its folder for that session. Restarting restores the saved output folder. Choosing an output folder explicitly updates the saved preference.

In Settings, **Quick Save for dropped images** has separate file name and folder checkboxes. File names are on by default. Folder adoption starts off. Hover over the folder button to see a temporary destination. Save numbers collisions. Replace overwrites the matching name in the current destination.

The installer and portable app are unsigned. See the accompanying test report for platform coverage.
