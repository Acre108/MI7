# A low-poly style for Pebble Court

**Draft for review.** Start with one playable starter apartment and one avatar. Use that room to settle the art direction before converting the catalogue. The first decision is how much faceting suits a face at the distance players usually see one.

## Visual target

The reference shows a warm isometric apartment on a plum backdrop. An angular red bob and pointed leaves have strong outlines. The cheeks and rose sofa cushions turn more gently into shadow. Honey-coloured floorboards show broad patches of grain, and a repeated triangle motif ties the sage wall, rug, and pots together. The glowing shade and the shadows beneath the stools give the objects weight.

| Element | Direction to try in-game |
| --- | --- |
| Shape | Spend geometry on the outline. Give a cushion one broad bevel, a stool an octagonal rim, and a leaf a visible centre fold. Use the smoother planes on faces and upholstery. |
| Surface | Use a few neighbouring tones for plaster, wood, and fabric. Size the grain and pattern so they are visible at normal zoom and settle into a quiet field when the camera pulls back. |
| Colour | Use sage, honey, dusty rose, and plum for the sample room. Carry the contrast between walls, floor, and furnishings into other themes using each theme's own colours. |
| Light | Start with the existing warm sun, sky fill, and contact shadows. Tune them together so the face remains readable, the lamp shade looks luminous, and the sofa feet meet the floor. |

## 1. Build the reference apartment

Use a development-only preview of `defaultApartmentLayout()` in `shared/rooms.ts`. Keep the starting layout, camera framing, and avatar look identical for the comparison. Restyle the existing sofa, log stools, stump table, shell lamp, knitted rug, fern, and wall print. Add the edge treatment, door, wall border, and floorboards early enough to judge the furniture in context.

Build two versions of the same avatar head: one with broad cheek planes and one with a softer transition. Give both the same eyes, expression, hair, and lighting. Compare them standing by the door and sitting on the sofa. A face that works in the avatar editor also needs to read across the room.

**Review deliverable.** Capture matched before-and-after views from all four camera rotations at normal play zoom, plus a short walk, turn, and sit sequence. Choose the head treatment and the strength of the surface texture. Keep the approved room and captures as the reference for later work.

## 2. Turn the approved shapes into shared recipes

Translate the successful prototype shapes into `client/src/render/models.ts`. Trial a single bevel for upholstered boxes, 8–12 sides for round furniture, and a folded blade for foliage. Treat those counts as starting points. A stool at room scale and a small brass drawer pull need different amounts of detail. Share the resulting geometry and materials through the existing caches.

Use `client/src/render/textures.ts` for wood grain, plaster variation, and printed motifs. Keep finishes attached to the existing part roles so applying Dip-Dye still changes upholstery independently of wooden feet. Check the batched building meshes separately because their painted finish follows a different rendering path.

**Review deliverable.** Use `/?showroom` to compare a stool, upholstered seat, metal lamp, plant, and finished item. Inspect the same pieces in the catalogue, inventory, and placement preview. Check the rug border at the furthest zoom for shimmer.

## 3. Convert avatars, clothing, and pets

Work from the approved head in `client/src/render/avatar.ts`. Build each hairstyle around a recognisable outline, then fit ears, fringe, collars, sleeves, hands, and shoes to the moving body. Use the rabbit as the first pet in `client/src/render/pets.ts`: its ears should be legible from behind, and its feet should meet the floor between hops.

**Review deliverable.** View a light and a dark skin tone, short and full hairstyles, a hoodie, and the earned neckerchief in the editor and in a room. Watch a second player walk, greet, turn, and sit. Check the neck attachment, seat contact, and face from all four views, then watch the rabbit hop and rest beside the avatar.

## 4. Take the style into public spaces

| Location | What to settle there | In-game check |
| --- | --- | --- |
| The Court | Tree crowns, trunks, stone, grass, and water | Walk past trees in clear weather and rain. Check the avatar outline and how the new surfaces take wetness. |
| Lantern House | Interior walls, door frames, and transitions between floor materials | Walk through each doorway and rotate in the middle of the building. Check wall cutaways and furniture visibility. |
| Willow Lane | Roofs, striped awnings, shop lettering, and distant silhouettes | Walk from the gate to the pond, then zoom out. Check shopfronts at walking distance and the clockhouse silhouette in the overview. Inspect the sides and backs as the camera turns. |

## 5. Roll out by catalogue theme

Convert Cosy Cabin first, followed by Seaside, Greenhouse, and Sunday Studio. For each theme, choose one existing item that sets its character, review it in the sample apartment, then convert the rest of the set and its rewards. Include wall items, tabletop pieces, and keepsakes in the showroom review.

Keep saved item IDs, placement footprints, seat and surface heights, garment slots, and finish roles compatible. Verify those contracts by loading a previously furnished apartment, rotating and stacking items, sitting, applying a finish, and reconnecting as a visitor.

**Release check.** Before the prototype, record frame times, draw calls, and triangle counts in the starter apartment and in Willow Lane at street and overview zoom. Repeat on the same device with the same viewport, weather, avatar count, camera, and route. Compare median and 95th-percentile frame time, including on a lower-powered target device. Use the measurements and the matched screenshots to decide when to enable the style by default. Run the game tests and production build at each rollout stage.
