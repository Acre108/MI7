# Pixel Paint

The first version is implemented. Choose **Place a frame** or **Place a rug** from a drawing to claim the free display and place it with the drawing already attached. Once the display is in the room, **Try in room** previews edits locally before you publish.

Give every resident a pocket-sized paint box. From **Decorate → Pixel Paint**, they can draw a picture for their wall or design a repeating tile for a rug. The first playtest goal is to go from a blank canvas to something on display in under two minutes.

## One editor, two kinds of work

| Choose | Draw | See it in the room |
| --- | --- | --- |
| Picture | A 32 × 32 square with a preview at actual pixel size | A framed print shows the whole picture once. |
| Pattern | A 16 × 16 tile beside a live 3 × 3 repeat preview | A square rug repeats the tile three times in each direction, exactly as previewed. |

For example, pick **Pattern**, fill the tile cream, then draw a blue diagonal from corner to corner. The neighbouring copies update with each stroke, so the player can see whether the stripe joins at the seam. **Try in room** shows the rug at their feet. They can go back to change a pixel before choosing **Display**. Room previews are local to the maker.

## The paint box

- Start with a white canvas, the pencil selected and 16 named swatches including black and white. Offer pencil, straight line, fill bucket, eyedropper and eraser. The eraser restores white. Keep the first palette opaque so the same design reads consistently on a wall and underfoot.
- Make every mark snap to the pixel grid. Connect fast pencil movements without gaps. Dragging a line previews it until release. Fill changes the connected region of the starting colour, stopping at the tile edges. Undo and redo operate on whole strokes or fills.
- Let players zoom the drawing grid while the preview keeps its scale. On touch, use one finger to draw and explicit zoom buttons. On keyboard, arrow keys move the cell cursor, Space applies the tool, and a second Space sets a line's endpoint. Label swatches and show the selected colour and tool.
- **My designs** holds pictures and patterns under the player's account. Use a generated title such as “Picture 1” so naming is optional. Autosave the private draft after a stroke pauses. Show saving, saved and retry states. **Duplicate** makes a separate design for trying a different colourway.

## Bringing work into the home

Give every home owner access to a plain frame and a square rug through Decorate. Reuse wall placement for the frame and floor placement for the rug, including existing fit checks and wall cutaways. Offer one free display of each kind for the pilot. The art library travels with the owner when they move.

**Display** publishes a saved revision to the chosen frame or rug. Later edits stay private until **Update display**. Taking a display down clears its reference and keeps the drawing in the library. Deleting a displayed design tells the player where it is used and removes its displays on confirmation.

If the proposed Kudos stand ships, add **Feature on my stand** for one finished design. A visitor can inspect the picture or repeat in-game and give Kudos under the same once-per-maker weekly limit as external work. Drawing, saving and decorating are free and can ship independently of Kudos.

## Implementation

1. **Editor and preview.** Use a small indexed pixel buffer and an HTML canvas. Define the versioned palette and dimensions once in shared code. Build picture and repeat previews from the same pixels. Start with pencil, fill and undo to test the drawing feel on mouse and touch before wiring up persistence.
2. **Save and publish.** Store a design ID, owner, kind, title, format version, draft revision and pixel data in SQLite. Store the displayed revision as a separate snapshot. Validate ownership, dimensions, palette indices, title length and payload size on the server. Start with 12 designs per player. Check the expected revision on save so a stale tab can preserve its drawing as a copy. Load the library on demand.
3. **Render and place.** Put an optional published-design reference on the placed display instance. Keep catalogue IDs stable and accept old placements without this field. Build the canvas texture in the client renderer, sample with nearest-neighbour filtering and map it only onto the picture face or rug top. Cache visible textures by design and revision, release them when unused, and use a plain surface if a design is unavailable.
4. **Visitor visibility.** Serve only published pixels to authorised room visitors. Let visitors hide or report a display from its inspection panel, with the exact displayed image and revision attached to the report. A moderator takedown should clear that revision from room and stand views, including rooms already open.

## Playtest and release checks

Ask a first-time player to draw a framed face and another to make a striped rug. Time each from opening Decorate to displaying the result. Watch whether they find undo, notice a broken seam, and understand when a visitor can see their changes.

Test fill boundaries, stroke-level undo, fast drags, edge-to-edge repeats, touch input and keyboard drawing. Check save/reload pixel equality, stale-tab saves, private edits to a displayed piece, moving house, removal and old saves. Inspect the frame and rug at all four camera angles in both render styles, including a front wall cutting away. Run `npm test` when implementing.
