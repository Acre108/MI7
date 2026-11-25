# A low-poly style for Pebble Court

**Draft for review.** Start with one playable starter apartment and one avatar. Use that room to settle the art direction before converting the catalogue. The first decision is how much faceting suits a face at the distance players usually see one.

## Visual target

The reference shows a warm isometric apartment on a plum backdrop. An angular red bob and pointed leaves have strong outlines. The cheeks and rose sofa cushions turn more gently into shadow. Honey-coloured floorboards show broad patches of grain, and a repeated triangle motif ties the sage wall, rug, and pots together. The glowing shade and the shadows beneath the stools give the objects weight.

| Element | Direction to try in-game |
| --- | --- |
| Shape | Spend geometry on the outline. Give a cushion one broad bevel and a stool an octagonal rim. Use the smoother planes on faces and upholstery. Natural things (leaves, trunks, flowers, fruit, soil) stay rounded, so plants read as soft against the faceted furniture. |
| Surface | Use a few neighbouring tones for plaster, wood, and fabric. Size the grain and pattern so they are visible at normal zoom and settle into a quiet field when the camera pulls back. |
| Colour | Use sage, honey, dusty rose, and plum for the sample room. Carry the contrast between walls, floor, and furnishings into other themes using each theme's own colours. |
| Light | Start with the existing warm sun, sky fill, and contact shadows. Tune them together so the face remains readable, the lamp shade looks luminous, and the sofa feet meet the floor. |

## 1. Build the reference apartment

Use a development-only preview of `defaultApartmentLayout()` in `shared/rooms.ts`. Keep the starting layout, camera framing, and avatar look identical for the comparison. Restyle the existing sofa, log stools, stump table, shell lamp, knitted rug, fern, and wall print. Add the edge treatment, door, wall border, and floorboards early enough to judge the furniture in context.

Build two versions of the same avatar head: one with broad cheek planes and one with a softer transition. Give both the same eyes, expression, hair, and lighting. Compare them standing by the door and sitting on the sofa. A face that works in the avatar editor also needs to read across the room.

**Review deliverable.** Capture matched before-and-after views from all four camera rotations at normal play zoom, plus a short walk, turn, and sit sequence. Choose the head treatment and the strength of the surface texture. Keep the approved room and captures as the reference for later work.

## 2. Turn the approved shapes into shared recipes

Translate the successful prototype shapes into `client/src/render/models.ts`. Trial a single bevel for upholstered boxes, and 8–12 sides for round furniture. Parts with the `natural` role keep their classic rounded shape. Treat those counts as starting points. A stool at room scale and a small brass drawer pull need different amounts of detail. Share the resulting geometry and materials through the existing caches.

Use `client/src/render/textures.ts` for wood grain, plaster variation, and printed motifs. Keep finishes attached to the existing part roles so applying Dip-Dye still changes upholstery independently of wooden feet. Check the batched building meshes separately because their painted finish follows a different rendering path.

**Review deliverable.** Use `/?showroom` to compare a stool, upholstered seat, metal lamp, plant, and finished item. Inspect the same pieces in the catalogue, inventory, and placement preview. Check the rug border at the furthest zoom for shimmer.

## 3. Convert avatars, clothing, and pets

Work from the approved soft head in `client/src/render/avatar.ts`. Build each hairstyle around a recognisable outline, then fit ears, fringe, collars, sleeves, hands, and shoes to the moving body. Use the rabbit as the first pet in `client/src/render/pets.ts`: its ears should be legible from behind, and its feet should meet the floor between hops.

**Review deliverable.** View a light and a dark skin tone, short and full hairstyles, a hoodie, and the earned neckerchief in the editor and in a room. Watch a second player walk, greet, turn, and sit. Check the neck attachment, seat contact, and face from all four views, then watch the rabbit hop and rest beside the avatar.

## 4. Take the style into public spaces

| Location | What to settle there | In-game check |
| --- | --- | --- |
| The Court | Stone, grass and water (tree crowns and trunks stay rounded) | Walk past trees in clear weather and rain. Check the avatar outline and how the new surfaces take wetness. |
| Lantern House | Interior walls, door frames, and transitions between floor materials | Walk through each doorway and rotate in the middle of the building. Check wall cutaways and furniture visibility. |
| Willow Lane | Roofs, striped awnings, shop lettering, and distant silhouettes | Walk from the gate to the pond, then zoom out. Check shopfronts at walking distance and the clockhouse silhouette in the overview. Inspect the sides and backs as the camera turns. |

## 5. Roll out by catalogue theme

Convert Cosy Cabin first, followed by Seaside, Greenhouse, and Sunday Studio. For each theme, choose one existing item that sets its character, review it in the sample apartment, then convert the rest of the set and its rewards. Include wall items, tabletop pieces, and keepsakes in the showroom review.

Keep saved item IDs, placement footprints, seat and surface heights, garment slots, and finish roles compatible. Verify those contracts by loading a previously furnished apartment, rotating and stacking items, sitting, applying a finish, and reconnecting as a visitor.

**Release check.** Record frame times, draw calls, and triangle counts in both styles, in the starter apartment and in Willow Lane at street and overview zoom. Repeat on the same device with the same viewport, weather, avatar count, camera, and route. Compare median and 95th-percentile frame time, including on a lower-powered target device. Use the measurements and the matched screenshots to decide when to enable the style by default. Run the game tests and production build at each rollout stage.

## Progress

Stage 1 is built and waiting for review.

- **Reference room.** `/?reference` shows the starter apartment in either style, with matched cameras. Its key bindings switch the style, sample palette and pattern strength, save a capture, or save all four views in both styles. The URL records every choice, so any capture can be reproduced.
- **In-game switch.** The gem button under the zoom controls switches the low-poly look for that browser only. `?style=lowpoly` or `?style=classic` overrides it.
- **How it works.** `client/src/render/lowpoly.ts` changes how each part shape is built, so every catalogue item converts without edits to its part list. Upholstery and lamp shades keep smooth normals; everything else is flat-shaded. Caches include the style in their keys, so the two looks can be switched without a reload.
- **Head (decided 25 November 2026): soft.** The head keeps its ten-sided outline with smooth shading, so the face turns gently into shadow like the upholstery and the rounded plants. Flat-shaded cheek planes were trialled and dropped, and the switch for them was removed.
- **Still open for review.** Choose the pattern strength. The sample palette (sage, honey, dusty rose and plum) exists only in the reference room. In the game, rooms keep their own colours.

## Lighting

The goal is a cosier room: lamps and windows should do visible work, and the fill light should vary across the room instead of lighting every surface evenly. Everything here applies to the low-poly look only, so the classic look can serve as the comparison.

**Done:**

- **Lamps cast light.** Every item with `light: true` now gives off real light as well as glowing. Lamps get a warm amber point light, and candle-type sources flicker slightly. Windows spill cool daylight into the room, except outdoors, where facade windows light nothing. A fixed pool of six lights follows the sources nearest the camera focus (`client/src/render/lamps.ts`). The light count never changes, so shaders compile once per style switch, not each time a lamp is placed.
- **Less flat fill light.** The even fill (`lightBalance` in `style.ts`) is turned down by half and given more contrast between a pale sky tone above and a warmer floor-bounce tone below. Tops, sides and undersides now separate, and corners away from lamps fall off.
- **Warmer sun.** Indoors the sun is warmer and about 20% dimmer, with slightly higher exposure, so the lamps carry the mood.

**Next to try:**

- **An evening mood.** The game has no time of day. Dimming the sun further in the evening, or giving rooms a lamps-on setting, would show the lamps at their best.
- **One lamp casting shadows.** Giving the nearest lamp shadows would ground furniture beside it, but test the cost first.
- **A cheaper floor glow.** A soft decal under each lamp could replace point lights on low-powered devices.
- **Lamp-light colours per theme.** Cabin candlelight could run more orange, and Sunday Studio a cleaner white.

**Checks:**

- **Readability.** Faces and name tags must stay readable in the darkest corner of the starter apartment and of the Lantern House.
- **Hot spots.** Wall lights (sconce, porthole, cabin window) must not leave hot spots on the wall.
- **Outdoors.** Lamp-posts in the Court and Willow Lane should look subtle in clear weather and stronger in rain and fog.
- **Cost.** Point lights add work for every pixel, so include them in the release-check measurements. Plan a fallback of three lights for lower-powered devices.

## Remaining items

The starter apartment's seven items are done. Every other item converts automatically, but each still needs a showroom review from all four views. The flags come from scanning each item's parts and show where trouble is most likely. They don't replace the review.

| Theme | Items | Likely to need hand fixes |
| --- | --- | --- |
| Cosy Cabin | Plaid Armchair, Quilted Bed, Brass Lantern, Cabin Window, Pot-bellied Stove, Long-case Clock, Spindle Chair, Log Bookcase | Log Bookcase: 38 parts, mostly book spines that may look busy |
| Seaside | Striped Deckchair, Driftwood Bench, Beach Hut Dresser, Sandcastle, Model Sailboat, Lighthouse Lamp, Rope Rug, Lifebuoy, Porthole Window | Rope Rug drops from 40 sides to 12. Lifebuoy and Porthole rings lose their many sides. |
| Greenhouse | Potting Bench, Tulip Sconce, Watering Can, Monstera, Succulent, Lemon Tree, Wicker Chair, Meadow Mat | Wicker Chair and Meadow Mat fake cushions and flowers with flattened spheres. The plants' leaves, stems and fruit are natural and stay rounded. |
| Sunday Studio | Globe Floor Lamp, Terrazzo Plinth, Cube Shelf, Squiggle Rug, Tulip Vase, Shapes Print, Cloud Chair, Oval Coffee Table, Record Player | The oval table top drops from 36 sides to 12. The record player's deck becomes visibly faceted. |
| Keepsakes | Paper Lantern Floor Lamp, Card-Index Cabinet, Chime Mobile | None flagged |
| The Court | Park Bench, Lamp Post, Parasol Table, Bistro Chair, Bandstand, Bird Bath, Flat Window, Old Plane Tree, Flower Planter | None: the tree, planter and window-box plants are natural and stay rounded |
| Willow Lane | Hearth Bakery, Finch Books, Clay & Kiln, Wild Stem, Sage Cottage, Market Clock, Pillar Box, Orchard Stall | Batched buildings that follow a separate rendering path. The four shops have 42 parts each and painted lettering. |

Beyond the catalogue:

- **Floor and wall materials.** Planks and plaster have low-poly versions. Tile, hex, terrazzo, checker, logs, tartan, stripes and fern still use the classic textures.
- **Thumbnails.** Catalogue and inventory thumbnails (`thumbs.ts`) now render and cache per style (`bf00ae5`). Check them in the review alongside each item.
- **Avatars (stage 3).** Body, hands, shoes, all five hairstyles, the four tops, the three bottoms and the neckerchief. So far only the heads have low-poly versions.
- **Alien and robot bodies (stage 3).** Both are built on the human skeleton, so clothes, seats and animations fit unchanged. The alien uses the soft head with its own eyes and antennae. The robot's box head gets one bevel and flat planes in the low-poly style. Check all three with B in `/?reference`.
- **Pets (stage 3).** Every pet, starting with the rabbit.
- **Outdoor surfaces (stage 4).** Grass, cobbles, gravel, water, planting beds, the hedge and the brick facade.
- **Performance (release check).** Frame time, draw calls and triangle counts, now including the lamp lights.
