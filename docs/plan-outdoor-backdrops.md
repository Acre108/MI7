# Plan: backdrops for the shared outdoor places

**Status:** closed (30 November 2026). All three places are built: the Court and the Roof Terrace with their doors (milestones 1, 2 and 4), and Willow Lane, which was settled outside this plan (§5). Since then, the last open question is settled and built: a back flat in the Court's wings looks down into the real Court (open question 5).

Decided: the Court's walls are lowered to a storey; the Court's wings show the real neighbours' balconies; the harbour is south of the Roof Terrace.

Where the build differs from the plan:
- **The yard is 32 tiles square**, a four-bay building each way, with the Court in its north-west corner, so its two walls are the north and west wings' ground floors and each wing is one whole building of the block (north 0, east 1, south 2, west 3).
- **The wings' balconies are stacked**, four tiles deep, one per bay on every floor, with the floors above standing back behind them. A neighbour's balcony shows their own pieces where they put them.
- **The Roof Terrace is on the south wing**, the one on the quay, not the north: from the north wing the harbour was eighty tiles off and out of reach of any pan. Now the quay and the water are just below the railing, and the yard is behind, down inside the block.
- **Shared places refresh from the code** each time the server starts (their layout and address), since nobody owns them.
- **Willow Lane didn't wait for a plan of its own.** Its backdrop is the `willow-lane` row in `BACKDROPS`, at `level: 'lane'`: two-storey rendered cottages with tiled roofs, the pavement and road, hedgerows, and woods in its windows' views. Both ends of the lane open onto it through a `threshold`, and the camera follows the player. Quay Market and Stoa Promenade reuse the same street (`streetShape` in `shared/village.ts`) with rows of their own.

**Scope:** the out-of-focus scenery round the three shared outdoor places: the Court, the Roof Terrace and Willow Lane. Balconies and gardens already have theirs. The Lantern House, Common Rooms and corridors are indoors, and their windows already paint a view.

Today all three float on a diorama base against a plain sky (§1). They should sit in the same world as the homes: the Court in the middle of Pebble Court's block, the Roof Terrace on top of it, and Willow Lane in Dunbar's high street.

---

## 1. How each place looks now

| Place | Size | Walls | Open edges | Camera | Where it is |
|---|---|---|---|---|---|
| **The Court** | 16 × 14 | North and west: the block's brick facade, 7 rows high, with `facade-window`s and the door in the north wall | Hedge, south and east | Fixed | Pebble Court's block, Port Schelling |
| **The Roof Terrace** | 14 × 12 | North: the stair tower, 7 rows high, door in it | Railing, east, south and west | Fixed | On top of the block |
| **Willow Lane** | 48 × 18 | A garden gate in the west edge | Hedge all round | Follows the player, zooms out to 0.3 | Dunbar's high street |

What breaks the illusion today:
- **The Court** reads as a box of walls on a slab. The block's other wings, its upper floors and its roofs aren't there, so nothing explains the walls stopping at the first floor or what's past the hedge.
- **The Roof Terrace** is a roof with nothing round it: no neighbouring roofs, no drop, no skyline.
- **Willow Lane** stops at the hedge. The lane runs off the end of the slab, and there's no town behind the shops or fields beyond the trees.
- **The doors** in the Court and on the roof don't lead anywhere (they have no `to`); you get about with the HUD's "Up to the roof" and the dock.

---

## 2. Principles carried over

Everything in [plan-backdrops.md](plan-backdrops.md) and AGENTS.md's "Backdrops live in one table" still holds:
- **One table.** Each place's backdrop is a row in `BACKDROPS`, named by the shape's `backdrop`. Nothing new is hard-coded in the renderer by room id.
- **Seen from all four sides.** Anything that could stand between the camera and the room goes in a cut group and drops when its side faces the camera; everything else stays under the sight line (`SIGHT ≈ 0.92 × d`).
- **Fitting the room.** The building the room belongs to is written into the room's depth (`occlude`), so the room tucks in behind it instead of being pasted over it.
- **Out of focus, scenery only.** Blurred by distance, never clicked, walked on, saved or sent.
- **One world.** The same buildings, facades, street life, time of day, weather and seasons as the homes' backdrops. Places that are the same place must agree: a back flat's balcony in Pebble Court's block looks down into a courtyard, so the Court should look up at back-flat terraces.

---

## 3. The Court (the example)

The Court is the garden in the middle of Pebble Court's block. The block's four wings stand round it; the starter flats' back balconies look down into it.

```
 Plan (looking down)

        north wing: the block's back facade, 5 storeys, terraces on the 2nd floor and up
   ┌══════════════════════════════════════════════┐
   ║┌──── the Court's north wall (ground floor) ───┐│
 w ║│                                              │║ e
 i ║│          THE COURT  16 × 14                  │║ a
 n ║│                                              │║ s
 g ║└────────────── hedge ─────────────────────────┘║ t
   ║        a path, a strip of lawn, trees            ║
   ║   south wing across the garden, 5 storeys        ║
   └══════════════════════════════════════════════┘
```

- **The north and west wings** rise behind the Court's two walls: the walls become their ground floor, taking the facade look as a balcony's wall does, and the wing carries on above with back-flat windows and terraces up to a flat roof with chimneys. When the camera is north (or west), that wing drops to a floor-plan section, as a balcony's own building does.
- **The south and east wings** stand across the garden beyond the hedge: a path, a lawn strip with a few trees, then the wing's ground floor and the storeys above. Each drops when its side faces the camera, if it's tall enough to hide the Court (the far row's rule).
- **Corners close the block.** The wings meet at the corners, so turning the view never shows an empty gap.
- **The wall height.** The Court's walls are 7 rows (3.5) high; a storey is 3.0. **Open:** lower them to 6 rows, or let the wing's ground floor be 3.5 tall? (Recommendation: lower to 6 rows. Its `facade-window`s sit on row 4 and would move to row 3, so it's a layout change, not a save change: the Court is seeded, not owned.)
- **Life.** A few people crossing the far paths, washing on a terrace or two, windows lit at night. The real residents' balconies aren't shown (see open questions).

**What the engine needs for the Court:**
1. **East and west cut groups.** Today only north and south drop, because a balcony's neighbours never stand east or west of it in a diagonal view. The Court has wings on all four sides, so cut groups gain `e` and `w`, dropping on the camera's east-west component the way `n` and `s` drop on its north-south one.
2. **Rows along z.** The backdrop builder lays rows along x. The wings to the east and west run along z: a row builder that takes a direction.
3. **Ground level** is already there (gardens: `level: 'ground'`).

---

## 4. The Roof Terrace

On top of the block, five storeys up, reached by the stair tower.

- **Round it:** the block's other roofs at the same height, with parapets, chimney stacks, skylights and a water tank or two, all low enough to see over. Taller neighbours in the next block poke up beyond and drop when their side faces the camera.
- **Down:** the street canyons between blocks, far below, and the Court inside the block, seen from the north side.
- **Beyond:** Port Schelling is a harbour city, so the skyline gives way to the harbour and the sea on one side. **Open:** which side? (Recommendation: the south, so it shows from the default view.)
- **Engine:** a third level, `'roof'`: the room's floor is the building's roof, `storeys × STOREY_HEIGHT` above the street. The roofs round it are kit at height 0, like a balcony's neighbouring terraces; the street and the Court are far below. The pan reach (`panLimit`) takes the drop, as it does for high floors.
- **Wind** is already 1.6 here.

---

## 5. Willow Lane (built)

Built outside this plan: what went in is described at the top. What's below is the first thinking, kept for the record.

Dunbar's high street, a market town lane 48 tiles long with shops along the north side.

- **Behind the shops (north):** their back yards and the backs of the next street's houses, a church tower, then hills. The shops themselves are furniture and fade as you pass; the backdrop behind them drops north, as a garden's house does.
- **Beyond the trees (south):** the meadow running down to a river, fields and hedgerows, and hills in the distance.
- **The lane carries on.** The cobbles run out of the room at both ends into the backdrop: more shops and houses to the east, the lane bending out of town to the west past the gate.
- **The follow camera** zooms out to 0.3, much further than a balcony. The backdrop's ground and reach have to cover that (`backdropReach` with `FOLLOW_MIN_ZOOM`), and the blur has to stay cheap over a wide view.
- **Engine:** ground level, rows along x behind and in front, and the street ends as kit. Nothing new beyond the Court's work.

---

## 6. Doors

The places' doors should say where they lead, like the homes' (`Doorway.to`):
- **The Court's door** goes into the block: the lift's "where to?" panel, with this building's floors (the starter block's corridors) and the places round about.
- **The Roof Terrace's door** goes down the stairs: the same panel.
- **Willow Lane's gate** is the way out of town: the panel (Dunbar's Common Room and the map).

The HUD's "Up to the roof" and "Down to the Court" chips stay as shortcuts.

---

## 7. Code layout

- `shared/backdrops.ts`: three new rows (`court`, `roof`, `willow-lane`), `level: 'roof'`, and wings (rows with a direction) in the row type.
- `shared/rooms.ts`, `shared/rooftop.ts`, `shared/village.ts`: each shape names its backdrop and a fixed address (place and building); the doors get `to`.
- `client/src/render/backdrop.ts`: east and west cut groups, rows along z, the roof level, roofscape kit, the lane's ends.
- `client/src/render/world.ts`: the Court's and the roof's walls take the facade look (they already have the code path from balconies).

---

## 8. Milestones

1. ✅ **The Court.** East and west cuts, wings turned into place, the four wings round the yard with their balconies and the real neighbours', the wall height.
2. ✅ **The Roof Terrace.** The roof level, the roofscape, the drop to the quay and the yard, the harbour.
3. ✅ **Willow Lane.** Settled outside this plan (§5).
4. ✅ **Doors.** The Court's and the roof's doors open the "where to?" panel, with the block's floors.

Each ends with the four-view check (AGENTS.md) by day and night, in rain and snow, and on a phone-shaped screen.

---

## 9. Checks

**Tests** (each checked by breaking the code it guards):
- every public outdoor place has a backdrop, and every backdrop row is used
- the Court's backdrop has wings on all four sides and the roof's has neighbours on all four; every cut group is one of `n`, `s`, `e`, `w`
- nothing outside a cut group rises above the sight line from the room (`SIGHT`)
- the ground reaches past the furthest view, including Willow Lane's follow camera
- the three doors lead to the panel

**In the browser:** each place in the showroom through all four views, zoomed out and panned to the limits.

---

## Open questions

1. ~~The Court's walls~~ Lowered to 6 rows, a storey.
2. ~~Real neighbours~~ Yes: the Court's wings show the back-flat residents' balconies as they've set them out. They're sent once, when you come into the Court; a change on a balcony shows next time.
3. ~~The harbour~~ South of the Roof Terrace, which moved to the south wing so it's in reach.
4. ~~Willow Lane~~ Settled outside this plan (§5).
5. ~~A back flat's own view~~ Decided (30 November) and built: yes. A back flat in one of the Court's four wings (`overlooksCourt`) looks down from its balcony into the real Court.
   - **What it shows.** The Court's ground, hedge and pieces as they're set out, and its people, who walk to where they are each second (`RoomSnapshot.court`, the `court.people` push). Nobody is named, and people you've blocked aren't shown. The neighbours' balconies round the yard are the real ones, as the Court shows them, less your own.
   - **How it's built.** The balcony gets the Court's row without its `level`, so the room stays a balcony (its pan reaches down to the yard). The block is built in the Court's frame, then turned and moved so the balcony's bay and floor is where the room is (`buildCourt` in `render/backdrop.ts`).
   - **Seen from all four sides.** The balcony's own wing drops above its floor when the camera is north, as any balcony's building does. The wings either side drop to the same height on their sides. The wing across the yard is too far off to need it. Court pieces taller than the balcony's floor (trees, from the first floor) go when their side faces the camera.
   - **Where it differs from the Court's own view.** Above the balcony, its wing stands flush behind the room's wall, without balconies: stacked balconies above would hang over the room and hide it.
   - Back flats beyond the four wings, and in the city's other blocks, keep the generic courtyard (`city-court`).
