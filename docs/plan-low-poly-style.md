# A low-poly style for Pebble Court

**Status (29 November 2026):** everything has a low-poly version now. That covers furniture, pets and garments from their part lists, plus the avatar body and hair, every floor and wall material, and every kind of outdoor ground. Lamps cast light and follow the day/night cycle. Still to do:
- review the rest of the catalogue from all four views (step 4)
- the stepping stones, hedge and brick facade
- the release check (step 5)
- three things to look at with fresh eyes: the hairline, the checker floor and the disc rule (under each step below)

Classic stays the default. Low-poly is a preview behind the gem button. A third look, illustrative (`?style=illustrative`, see the README), is being explored separately and isn't part of this plan.

## Visual target

The reference shows a warm isometric apartment on a plum backdrop. An angular red bob and pointed leaves have strong outlines. The cheeks and rose sofa cushions turn more gently into shadow. Honey-coloured floorboards show broad patches of grain, and a repeated triangle motif ties the sage wall, rug, and pots together. The glowing shade and the shadows beneath the stools give the objects weight.

| Element | Direction |
| --- | --- |
| Shape | Spend geometry on the outline. Give a cushion one broad bevel and a stool an octagonal rim. Use the smoother planes on faces and upholstery. Natural things (leaves, trunks, flowers, fruit, soil) stay rounded, so plants read as soft against the faceted furniture. |
| Surface | Use a few neighbouring tones for plaster, wood, and fabric. Size the grain and pattern so they are visible at normal zoom and settle into a quiet field when the camera pulls back. |
| Colour | Rooms keep their own colours. The sample palette (sage, honey, dusty rose and plum) is only for the reference room. |
| Light | Warm sun, a contrasty sky-and-floor fill, and lamps that do visible work, more so after dark. |

## How it works

- **Parts.** `client/src/render/lowpoly.ts` changes how each part shape is built, so anything made from a part list converts without edits:
  - boxes get one bevel, and rounds get 6–12 sides by size (`sidesFor`)
  - upholstery (`role: 'fabric'`) and glowing shades keep smooth normals; everything else is flat-shaded
  - natural parts keep their classic rounded shape (`models.ts`)
- **Surfaces.** `client/src/render/lowpolyTextures.ts` draws the low-poly wood, fabric, knit and leaf textures, the planks and plaster materials, and the triangle wall border. The wall trim (`addWallTrim`, `world.ts`) is a skirting board and a frieze. It shows in both classic and low-poly: the frieze has triangles in low-poly and waves in classic (`borderTexture`). The illustrative look has none.
- **Caches.** Geometry, material and texture caches include `styleKey()`, so the looks can be switched without a reload. Catalogue and inventory thumbnails render per style (`thumbs.ts`).
- **Switching.** The gem button under the zoom controls switches the look for that browser. `?style=lowpoly` or `?style=classic` overrides it. `/?reference` shows the starter apartment in either style with matched cameras. Its keys switch the style, sample palette and pattern strength, and save captures.
- **Kiki & Bouba.** A player's Kiki & Bouba result changes their own avatar's silhouette in every look (`withAvatarStyle`, `style.ts`):
  - Kiki builds the avatar low-poly and sharper: fewer sides, pointed spheres, a faceted body.
  - Bouba builds it classic and extra round.
  - Low-poly avatars must stay distinct from Kiki ones: softer shading and more sides.
- **Reviewing items.** `/?showroom&items=<id>,<id>&style=lowpoly&zoom=1.6` frames a handful of pieces up close. Q/E turns the view.

## Decided

- **Head: soft** (25 November 2026). Ten-sided outline with smooth shading, so the face turns gently into shadow like the upholstery. Flat-shaded cheek planes were trialled and dropped.
- **Sample palette:** reference room only.
- **Still open: pattern strength.** The game uses 1. Settle it in `/?reference` with `[` and `]` once the new materials (step 2) are in, since they share it.

## Lighting

Built for low-poly first, and now in classic too (29 November 2026). Classic gets the lamp and window light, and the brighter glows and halos. Its fill is gentler than low-poly's, because its rounded shapes read with less contrast: `lightBalance` in `style.ts` has the two sets. The region map keeps the old even classic light, since it has no lamps. The illustrative look keeps its own light (`lampLight()`).

**Done:**
- **Lamps cast light.** Every item with `light: true` gives off a warm point light, and candle-type sources flicker slightly. Windows spill cool daylight indoors. A fixed pool of six lights follows the sources nearest the camera focus (`client/src/render/lamps.ts`), so shaders compile once per style switch.
- **Day and night.** Halos bloom after dark in both looks. In low-poly, indoor lamps brighten by 40% at night, street lamps go from faint at noon to full after dark, and window daylight fades with the sun and with grey weather.
- **Less flat fill light.** The even fill (`lightBalance` in `style.ts`) is halved, with more contrast between a pale sky tone above and a warmer floor bounce below.
- **Warmer sun.** Indoors the sun is warmer and about 20% dimmer, with slightly higher exposure, so the lamps carry the mood.

**Next to try:**
- **One lamp casting shadows,** to ground the furniture beside it. Measure the cost first.
- **A cheaper floor glow:** a soft decal under each lamp, as the fallback for low-powered devices.
- **Lamp colours per theme:** cabin candlelight more orange, Sunday Studio a cleaner white.

**Checks:**
- Faces and name tags stay readable in the darkest corner of the starter flat and the Lantern House, at night.
- Wall lights (sconce, porthole, windows) leave no hot spots on the wall.
- Lamp-posts in the Court and Willow Lane look subtle by day and stronger at night and in rain and fog.

## What's left

### 1. Avatar body and hair: built

The body, hands, feet, hair, and the original tops, bottoms, skirt and hood have a low-poly set in `bodyGeometry` (`avatar.ts`):
- ten sides or fewer, smooth-shaded like the head
- softer than Kiki's faceted set
- the torso and its stripe share ten sides from the same start angle, so the stripe sits flush

Checked standing, dancing and seated, with light and dark skin, a human and an alien.

- **For review:** where a hair cap meets the head, the hairline zigzags, because two ten-sided shapes cross. It suits the angular hair in the visual target, but needs a look at play zoom.
- **Still to check:** the robot, the hoodie and neckerchief, and walking from all four views.

### 2. Floor and wall materials: built

Every pattern has a low-poly recipe in `drawLowPolyMaterial`. Each keeps its classic layout, tile size and colours, with straight edges, flat bands and one light facet per piece, and no noise:
- **tile:** chamfered corners
- **hex:** a grid that repeats cleanly. Classic hexes show seams where the texture repeats; low-poly ones don't.
- **terrazzo:** angular chips
- **logs:** three-band logs
- **tartan:** crisp bands
- **stripes:** an edge shadow on each stripe
- **fern:** pointed leaflets
- **checker:** a half-strength facet

**For review:** the checker's facet still splits each square into two triangles slightly.

### 3. Outdoor ground: built

Every `GROUND` kind has a low-poly recipe (`drawLowPolyGround`, chosen in `groundTexture`):
- grass and meadow: triangle patches and blade wedges
- cobbles: chamfered setts
- flagstones: straight-sided slabs
- gravel and dirt: angular chips
- decking: straight grain and square nails
- sand: zigzag ripples
- water: faceted tones and straight glints
- planting beds and vegetable patches: pointed leaves

Checked by day in the Court and a cottage garden, whose backdrop picks up the same ground. Snow settles over it as before.

- **Still to check:** wet ground, Willow Lane, and a balcony.
- **Still classic:** the stepping stones, the hedge and the brick facade. They're meshes and a facade texture, not ground.

### 4. Review the catalogue

Every item converts automatically, but each needs a four-view look in low-poly (`&items=`, above). There are 156 pieces. This list is from scanning their parts; the flags show where trouble is likeliest:
- **Squashed spheres are discs.** A hard sphere much thinner one way (under 40%) is built as a chamfered disc that fills the part's box (`chamferedDisc` in `lowpoly.ts`). Faceted as a sphere it split into uneven slivers, so the Wicker Chair's fan back looked like a cracked shell.
  - It now gives clean polygons for the fan back, the Toilet, the Washbasin and the Sea-Mist Dome Lamp's base.
  - Upholstery keeps the soft sphere.
  - **For review:** check that it suits the other flat-sphere pieces (Meadow Mat daisies, Go Board stones, Hall Bench, Reading Nook Chair, Hearth Bread Cart, Snow Globe).
- **Looked at on 29 November, from two views,** and they read well:
  - starter-set and theme pieces: the Rope Rug, Lifebuoy, Oval Coffee Table, Record Player, Log Bookcase, Meadow Mat and Wicker Chair
  - the disc pieces: the Toilet, Washbasin, Snow Globe, Go Board, Crab-Shell Seat and Sun-Mane Settee
  - persona keepsakes: the Scorpion-Tail, Pinstripe Pleat, Blueprint Task and Arc Floor lamps, the Water-Bearer's Fountain, the Glass Cloche Stand, the Hanging Fern Basket and the Pastel Jukebox
- **Still to look at:**
  - the rest of the persona keepsakes (56 in all)
  - the Reversi Board (69 parts)
  - the Rain Chain and Sun Catcher
  - the rest of each theme
- **Fixtures and village buildings.** The village buildings (35–140 parts each) follow the batched path. Check roofs, awnings and lettering at street and overview zoom, and the sides and backs as the view turns. Workplace fixtures (Potter's Wheel, Millstone Pair, Clock Gear Workbench) have large rounds.
- **Thumbnails.** Check each item's catalogue thumbnail in low-poly alongside it.

Keep saved IDs, footprints, seat and surface heights, garment slots and finish roles unchanged. Natural parts stay rounded (see AGENTS.md).

### 5. Release check

This needs a real device: the headless browser used for the screenshots renders in software, so its frame times mean nothing. `/?reference` shows frames per second, draw calls and triangles in its card.

Record frame times, draw calls and triangle counts in both looks:
- in the starter flat, the Court and Willow Lane, at street and overview zoom, by day and at night
- on the same device, viewport, weather, avatar count, camera and route each time
- comparing median and 95th-percentile frame time, including on a lower-powered device, with the six lamp lights on

Decide on the three-light fallback from the numbers. Then make low-poly the default if the matched screenshots and the numbers support it. Run `npm test` and the production build at each stage.
