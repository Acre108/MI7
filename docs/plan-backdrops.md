# Plan: backdrops

**Status:** built in full. Milestones 1–4 gave balconies in every place their backdrop and every home an address, and moving house gives a fresh balcony. Milestone 5 (the Roof Terrace, the Court and Willow Lane) was built through [plan-outdoor-backdrops.md](plan-outdoor-backdrops.md), now closed.

Where the build differs from the plan, the text below has been updated. The main differences:
- The camera looks along the diagonals, so the next bays along never hide the balcony. Only the north and south sides drop (§2).
- After the first review, the balcony became a small roof terrace. The two storeys below step forward to its edge, so it sits on their roof, and the neighbours' terraces line up beside it (§1).
- The nearby building is also written into the room's depth, so the room tucks in behind a neighbour's railing instead of being pasted over the backdrop (§3).
- The walkers are avatars, the same model as the players.
- The blur is one pass whose radius grows smoothly with each pixel's distance from the room, not two bands (§3).
- There's no new setting. The backdrop follows the existing Weather detail setting (§7).

**Scope:** out-of-focus scenery around outdoor rooms. It starts with balconies: the rest of the building to each side, above and below, and the street underneath. The Roof Terrace, the Court and Willow Lane follow. Backdrops are scenery only. Nothing in them can be clicked, walked on, saved or sent, apart from which backdrop a room uses.

Today every room floats on a slab in an empty sky. That suits a flat, but a balcony only reads as a balcony when there's a building it hangs off and a drop below it.

---

## 1. What a balcony looks over

The balcony's north wall (`z: 0`) is the home's outside wall, so the building runs along x and the street lies to the south.

```
 Plan (looking down)                        Section (looking west)

   ┌──bay──┬──bay──┬═BALCONY═┬──bay──┬──     roof + chimneys ▲
   │  own building (cut away when the camera   facade         │   ┌──┐
   │  is north, see §2)                        ─────┐ storey n│   │  │ opposite
 z0 ───────────────┤ wall  ├────────────      balcony├══┐     │   │  │ row
                    │ 6 × 4 │                          │  │     │   │  │
                    └───────┘                   storeys│  ▼ drop  │  │
   pavement · · · · · · · · · · · · ·             below│          │  │
   road  ═══════════════════════════              ─────┴pavement─road─pavement─┘
   pavement · · · · · · · · · · · · ·
   ┌──opposite row of buildings──────┐        skyline, far and hazy, beyond
```

- **Own building.** The facade continues along the street for about 90 tiles each way, down to the pavement and up to a roof with chimneys. It's painted window cells, with front doors on the ground floor and string courses at each floor. The two storeys below your floor step forward, out to the front of the room's slab, and their flat roof carries a row of terraces, one per bay. Yours is the room; the neighbours' copy your slab and railings exactly, moved a bay (8 tiles) at a time. Above, the facade stands back with windows only, so nothing hangs over your terrace. So the room reads as a small roof terrace on the building below, not a floating slab.
- **Below.** A pavement at the building's foot, then a kerb, the road and the far pavement, with lamps and street trees. Other places have gardens, a lane, a beach or fields instead. Surfaces use ground letters from `GROUND`, so they share textures and the snow and wet rules.
- **Across the way.** A row of buildings of about the same height, with shopfronts at ground level in the city.
- **Beyond.** More rows behind your building and behind the far side, or the sea, or fields and hills, depending on the place (§6). The camera looks down at an angle without perspective, so there's no horizon to draw: anything far enough back sits above the top of the screen, and the sky shows over the roofs. Distance fades into the sky's colour.

### Which storey

A higher balcony pushes the street out of frame. These are screen offsets of the street's centre from the balcony at zoom 1, where the view is 12.5 units tall, so ±6.25 is the edge:

| Storey (≈3.2 units each) | Camera south | Camera north | Camera east/west |
|---|---|---|---|
| 1 | −6.0 (at the bottom edge) | +0.6 (behind the balcony) | −2.7 |
| 2 | −8.6 (off screen) | −2.1 | −5.4 |
| 3 | −11.3 (off screen) | −4.8 | −8.1 |

**Decided:** every balcony is on the second floor (storey 2). From the default view you look down the facade, and the street is just out of frame. Turning the view looks out over the street. So on rooms with a backdrop, lower the zoom floor from 0.7 to 0.55 and let the vertical pan reach down to the street. That way the street can be seen from every view.

### Every resident gets their own balcony

All balconies share the second floor, so what tells them apart is *where* on the street each one is.

- **An address for every home.** A home gains `address: { place, building, bay }`. `place` is the settlement, or `pebble-court` for starter homes. `building` is the building's number along the street, and `bay` is its position along the facade. When a player moves in, `rehouse` (`server/game.ts`) gives them the lowest address no other home in that settlement holds. When someone moves out, their address is freed for the next newcomer.
- **The address sets the view.**
  - **The building number** picks the building's colour (`buildingTint`; next-door buildings always differ), its door colour, its neighbours' heights, the colours of the shops opposite, and where the side streets fall (`sideStreetAfter`).
  - **The bay** sets the neighbours. An end bay looks past the corner down a side street. A middle bay has a neighbour's balcony on each side.
  - **Seeded from the address:** where lamps and trees stand, the gardens' sheds and washing lines, and how the neighbours' balconies are dressed.

  No two residents of a settlement see the same view, and every visitor to a balcony sees what its owner sees.
- **Moving gives you a fresh balcony.** Today `rehouse` keeps the home's id, so the balcony (`<homeId>~balcony`) and everything on it follows the player to their new house. Instead, moving does three things:
  - empties the old balcony back into the inventory, as the home already is
  - resets it to bare decking at the new address
  - sends anyone standing on it back inside, as the home does

  The room id stays the same, so links, access and the "Balcony" button don't change.
- **Enough addresses.** Each backdrop row says how many bays a building has. The street is as long as it needs to be, so a full place fills `max ÷ bays` buildings: 100 buildings of 4 bays for Port Schelling's 400.
- **Old homes.** When the server starts, homes saved without an address get one, oldest (`createdAt`) first, so long-standing residents keep the lower numbers. A home made later gets its address the first time it's loaded. A balcony copies its home's address whenever it's loaded.

---

## 2. Seen from all four sides

The AGENTS.md rule applies to backdrops too. The camera looks along a diagonal, so from the south the row across the way stands between the camera and the balcony, and from the north your own building does. The next bays along the facade lie off to the side in every view, so they never hide the balcony.

**Rule: backdrop pieces drop when their side faces the camera, the same way walls do.** Pieces are built into cut groups by side, each with the height it drops to. Each frame the renderer runs the test `updateWallVisibility` uses. A group whose side faces the camera squashes its walls to a low stub and hides its roofs. A section cap shows on top: a floor plan with the walls between flats and rooms drawn in, like a doll's house with its upper floors lifted off.

| Piece | Side | Drops to |
|---|---|---|
| Your building above the balcony's floor, along the whole row, with the neighbours' balconies on it | `n` | The balcony's floor |
| The rows behind your building | `n` | Their ground floor, so your building's cut isn't left alone |
| The row across the way, and the row behind it | `s` | Their ground floor, but only where they're tall enough to hide the balcony |
| Street, pavements, gardens, your building below the balcony | none | Never cut. They sit below the balcony in every view |

Everything else is kept low or far enough never to get in the way. Something `d` tiles from the balcony can stand `tan 33° × √2 × d` (about 0.92 `d`) above its floor without hiding any of it. The renderer checks that as it builds (`SIGHT` in `render/backdrop.ts`): it caps the far rows' heights, and it decides whether the row across the way needs to drop at all (Dunbar's doesn't). The neighbours' things are all under 1.1 tall for the same reason.

---

## 3. Out of focus

**Approach:** render the backdrop separately and blur only that.

1. The backdrop lives in its own `THREE.Scene` with the same camera, lit to match the room.
2. It renders into a half-resolution target with a depth texture.
3. Two blur passes run over it, across and then down, 13 taps each.
4. The result is drawn as a full-screen quad, then the room renders on top as it does now.

The diorama stays crisp, and the shallow-focus look strengthens the miniature, tilt-shift feel.

**Blur grows with distance.** Each pixel's radius comes from its distance to the room's box, rebuilt in world space from the depth: a small base plus a little more per tile, up to a cap. Radii are in world units, so they scale with zoom. The bays next to the balcony are a little soft, the street and the far side much softer, and open sky the softest. Haze toward the sky's lower colour comes from the backdrop scene's fog.

**Where the backdrop meets the room.**
- The blur is smallest there.
- The terrace's wall takes its building's look (`Backdrop.facadeLook`): its brick or render, in the building's colour.
- The backdrop copies the room’s sky fill and directional light so the wall and façade read under the same light.
- **Depth.** After the blurred colour goes down, your row (the building, the podium and the neighbours' terraces) is drawn again into the screen's depth buffer only, sharp and full size (`Backdrop.occlude`). The room is then drawn against that depth, so where a neighbour's railing stands in front of your terrace, the railing wins.

**Details that matter:**
- **Premultiplied alpha** in the render target and blur. Without it, edges against the transparent sky blur to dark fringes. The CSS sky (`WeatherView`) still shows above the roofline.
- **Caching.** The backdrop target is redrawn when the camera moves (pan, zoom, rotate), and otherwise about 16 times a second while street life moves, or 2–3 times a second for the light and weather. In between it costs one quad draw. A redraw is about 60 draw calls and 25,000 triangles at half resolution, or about 120 and 39,000 with the walkers in view. The depth pass for your row runs every frame and is cheap: depth only, no lighting.
- **Why not a depth-of-field pass (`BokehPass`)?** It would post-process the whole frame. That breaks the transparent canvas over the CSS sky and smears see-through faded items, rain sprites and name tags. It also costs far more on phones.

---

## 4. Light, weather, seasons and time

The backdrop has to agree with the diorama, so it reads the same state.
- **Materials.** These go through `outdoorMaterial`, so day and night, season tints and snow cover match. Street trees are `deciduous`.
- **Night.** Windows light up from a per-window seed, mostly warm with some curtained, fewer after midnight. Streetlamps glow as sprites, not real lights, because `LampLights` keeps a fixed count.
- **Rain.** The street gets a wet sheen (lower roughness) and haze thickens. Rain particles stay on the diorama, which already draws them only there.
- **Snow.** White settles on roofs, sills, balcony rails and the street, driven by `ground.snow`.
- **Fog.** It thickens the far band's haze until the opposite row is a shape.

---

## 5. Street life

Small figures walk the pavements and lanes, with umbrellas up in rain and snow. A two-car tram runs in the city, sailing boats pass on the sea, a tractor uses the village lane, and sheep stand in the fields. The walkers are avatars in random looks, the same model as the players, with the walk cycle and their own umbrellas: up to 16, on the stretch of street the camera can see. The vehicles and sheep are simple shapes. `streetLife` (`shared/backdrops.ts`) sets how many are out: night empties the street, rain thins it and snow more so. Each row's `life` sets how busy it is at most. Starting positions are seeded from the address. It's scenery only.

---

## 6. One table: `shared/backdrops.ts`

Following the ground and air-doodad pattern, every backdrop is a row in `BACKDROPS`. A row sets:
- the building: storeys, how much neighbours' heights vary, bays per building, buildings per block, and depth
- the facade: brick or render, its colours, trim, doors, the roof (flat, slate or tile), and chimneys
- the `bands` in front, from the facade outwards, each with a ground letter from `GROUND` and a use: pavement, road, garden, lane, beach, sea or field
- tram rails, lamps, and trees (street, garden or hedgerow)
- what's across the way: shops, a terrace, cottages in the fields, or nothing
- street life: walkers and a vehicle

| Backdrop | For | What's below and beyond |
|---|---|---|
| `city-street` | Port Schelling, and the starter flats | A five-storey brick mansion block over a cobbled street with tram rails and street trees, shops with awnings opposite, and more blocks behind |
| `back-gardens` | Dunbar | The rear of a three-storey terrace under a slate roof: fenced back gardens with sheds, trees and washing lines, a back lane, and the next terrace's backs |
| `seafront` | Stoa-on-Sea | Painted terraces over a promenade with a railing, beach huts on the sand, and the sea with sailing boats |
| `lane-fields` | The villages and farms | Rendered houses under tiled roofs, picket-fenced gardens, a lane with a hedgerow, hedged fields with sheep, cottages beyond, and hills |

**Choosing one.**
- `RoomShape` has `backdrop?: BackdropId | 'home'`. The balcony shape sets `'home'`.
- Each settlement row names its `backdrop`, and `backdropFor(shape, record)` resolves a room through its address's place.
- Places not in the table (the starter block) fall back to `city-street`.
- `freeAddress(place, taken)` picks the next address.

**Coverage.** `backdropReach()` works out from the camera constants (`shared/camera.ts`) how far the street can show: at the lowest zoom, on the widest and tallest screens, with the pan pushed to its limit. A test checks the ground (`BACKDROP_GROUND_HALF`) reaches past it.

---

## 7. Code layout

| File | Change |
|---|---|
| `shared/backdrops.ts` | New. The table, addresses (`freeAddress`, `addressAt`, `buildingTint` and friends), `backdropFor`, `streetLife`, `backdropReach` |
| `shared/camera.ts` | New. The room camera's numbers (view height, elevation, zoom limits, pan limit), shared by the renderer and `backdropReach` |
| `shared/settlements.ts` | `backdrop` on every settlement |
| `shared/balcony.ts` | `backdrop: 'home'` on the shape |
| `shared/types.ts` | `backdrop` on `RoomShape`, `address` on `RoomRecord` |
| `server/game.ts` | Addresses on start-up and on load (`assignAddresses`, `settleAddress`). `rehouse` gives a new address, empties and resets the balcony, and sends its visitors off |
| `server/store.ts` | `addressesIn(place)`. `saveUserWithRoom` takes extra rooms, so the balcony saves with the home |
| `client/src/render/backdrop.ts` | New. Builds the scenery from a row and an address, merged into one mesh per material. Owns the scene, target, blur, composite, cut groups and street life |
| `client/src/render/world.ts` | `setRoom` takes the view. The terrace slab replaces the floating base, and the wall takes the building's look. It passes the slab's bounds to the backdrop, and draws the depth pass between the backdrop and the room. Zoom floor and pan limit for backdrop rooms. The backdrop draws before the room |
| `client/src/render/weather.ts` | `haze`: the colour distant things fade into |
| `client/src/main.ts` | Passes the room record's backdrop to `setRoom` |
| `client/src/showroom.ts` | `&place=<settlement>&building=<n>&bay=<n>` on a balcony |
| `client/src/ui/debugMenu.ts` | Backdrop: blurred, sharp (to check the geometry) or off, and links to each place's balcony |
| Settings | None new. Weather detail Full draws it at half resolution with street life, Light at a third, and Off keeps the scenery but empties the street |

---

## 7b. Through the door

Each house has a glazed door out to its terrace (`balconyDoor` on the shape), and the terrace's own door leads back in.
- Clicking the door, or pressing Balcony or Back inside, walks you to the door. It swings open, you step into the doorway, and the room you're leaving freezes as a picture.
- The next room loads underneath, with the camera close on the door you've come through.
- A doorway-shaped opening grows out of that door, cutting the picture away, while the camera draws back. Going out, the old room brightens as it goes, like stepping into daylight.
- Back in, you arrive at the balcony door, not the front door.
- A home saved before its door existed has whatever stood in the doorway moved to the owner's inventory.
- The starter studio has no balcony door, because players have filled its walls. Adding one would push their things out.

## 8. Milestones

1. ✅ **Plumbing.** The layer, target, blur and composite. Side cuts, the balcony slab, zoom and pan changes.
2. ✅ **`city-street` in full.** Facade bays, the neighbours' balconies, the street, the opposite row and the rows behind, with night windows, rain, snow, fog and seasons.
3. ✅ **Addresses and the other balcony backdrops.** Every home resolves to its backdrop and has an address. Moving house gives a fresh balcony.
4. ✅ **Street life.**
5. ✅ **Other outdoor rooms.** Built through [plan-outdoor-backdrops.md](plan-outdoor-backdrops.md). The first thinking for each:
   - **Roof Terrace:** neighbouring roofs, chimney pots and water tanks at the same height, glimpses down into street canyons, and the skyline.
   - **The Court:** the block's other wings rising beyond the hedge, with windows facing in. The south and east wings drop on the camera's side.
   - **Willow Lane:** fields, trees and hills beyond the lane. It's sized to the follow camera's full range.

   Indoor rooms keep floating, since their windows already show a view.

---

## 9. Checks

**Tests** (each checked by breaking the code it guards):
- **`tests/backdrops.test.ts`:**
  - every settlement resolves to a backdrop, and every backdrop is used
  - every row's colours and ground letters are valid, and only the sea is water
  - balconies take their backdrop from the address, and other rooms have none
  - addresses count along the street, every resident of a full place gets their own, and buildings fill before the street grows
  - a freed address goes to the next newcomer
  - next-door buildings are never the same colour
  - the ground reaches past the furthest view
  - the street is busiest by day in fine weather
- **`tests/settlements.test.ts`:**
  - two residents of one place never share an address
  - a newcomer gets the address the last resident left
  - moving house returns the balcony's pieces to the inventory, leaves a bare balcony at the new address, and sends visitors off
- **`tests/saves.test.ts`:** homes saved before addresses get unique ones, oldest first, and an old balcony picks up its home's address.

**In the browser:** open `/?showroom&house=balcony&place=<settlement>` (add `&building=3&bay=0` for an end-of-row address) and turn it through all four views, by day and by night (`&time=21:30`), in rain and snow (`&weather=rain`). The debug menu's Backdrop section switches the blur off to check the geometry. Each time, check that:
- the player stays visible
- nothing in the backdrop stands solid between the camera and the balcony
- section caps and seams read cleanly through the blur
- the street shows when you look down or out
- there are no dark fringes against the sky

AGENTS.md has a "Backdrops live in one table" section with these rules.

All four places were checked this way, by day, at night, in rain and in snow, and on a phone-shaped screen.

---

## Open questions

- **Should the old balcony's pieces go back to the inventory when someone moves, or move with them to the new balcony?** Built as planned: they go back, to match the home.
- **Should the neighbours' balconies show real neighbours' decorations?** **Decided (5 December 2026): a player's space is made up until someone moves in, then it's real.** A neighbour's balcony, terrace or garden with nobody living there gets seeded dressing. Once a resident has the address, it shows what they've set out, as the Court's balconies already do. **Built in Pebble Court's block (5 December 2026):** every room in the block gets the lived-in balconies near it, street and back, as their owners set them out, bare where they haven't put anything out yet (`neighbourBalconies` in `server/game.ts`, within `BALCONY_DRESSING_REACH`). The Court, the Roof Terrace and the back balconies over the Court get every balcony round the Court too. Blocked players' balconies aren't sent, so they get seeded dressing. **Built in the places drawn from a row (5 December 2026):** a balcony or garden gets its lived-in neighbours along the row, on the same side and floor, within the same reach, each as its owner set out that kind of room (a garden's neighbours' gardens, a balcony's their balconies). Their terraces and gardens keep their slab, railings or fence and drop their seeded dressing (`neighbourTerrace`, `neighbourGarden`), and their own pieces go on them (`neighbourPieces`). Next door stands beside the room and never drops, so only pieces up to `NEIGHBOUR_DRESSING_TOP` (1.1) tall show, and only within the room's own size. Preview with `/?showroom&house=balcony&place=marrowgate&neighbours`: the bay to the east has the sample pieces (its parasol and lemon tree are too tall to show), the bay to the west is lived in but bare. **Still to do:** Dunbar's map (its terraces and gardens, `MapPlot.things`), where every neighbour still gets seeded dressing.
- **How much blur?** Decided (5 December 2026): it's right as it is. It's set by `uBase` and `uPerUnit` in `render/backdrop.ts` (0.03 and 0.011 world units).
