# Plan: a map of every place

**Status:** milestone 1 (Dunbar's homes) is built: every balcony and garden in Dunbar is a spot on one map of the town, with three sizes of house. Its first visual pass is done too (§9.1). Its green spaces and trees are done (§9.2–9.3). Milestone 2 is built: the town is drawn round Willow Lane, its main street meets the lane, and the lane's shops have grown to the town's scale in the room as on the map (§8.4). The country round the town is built, its animals wandering, all but the tractor (§9.5). Milestone 3 is built (§11): Pebble Court's block is one map, and every flat's balcony, the Court and the Roof Terrace are spots on it. Walk round it at `/?showroom&map=pebble-court`. Milestone 4 has begun with its last stage: Port Schelling's flats fill the blocks west of Pebble Court's, one city on one map (§10.7). Its other stages and the civic buildings (§9.4) are still to do. Mapping the other places is planned in §10.

## 1. The problem

Every outdoor room builds its own scenery from scratch. `render/backdrop.ts` has a builder for each kind of room: balconies, gardens, the Court, the Roof Terrace and the high streets. Each builder reads a row of `BACKDROPS` and makes up a street round the room.

Nothing makes those builders agree with each other. A terraced house's balcony showed a three-storey building, and its garden a two-storey one. When the front door also led to a street, one house had three doors out onto three different-looking streets. Each fix so far has been a patch that made two builders agree on one more number.

## 2. The idea

Each place gets one map: every building, street, yard, garden and lane in it. The map is scenery. Nobody walks on it, clicks it, saves it or sends it, as with backdrops now.

Every outdoor room is a spot on its place's map: a position, a height and a way it faces. The room is drawn sharp, as a diorama. The map round it is drawn out of focus, as backdrops are now.

Two rooms at the same place then always agree, because they're looking at the same thing:
- A house's balcony is on the front of its house, on the first floor.
- Its garden is behind the same house, at ground level.
- The street a balcony looks over is the one the houses opposite face.

## 3. The map

**Made by rules, not drawn by hand.** A place has to hold its resident cap: Dunbar 150 houses, Port Schelling 400 flats. So a generator lays each map out (`shared/placeMaps.ts`). It's deterministic, so every client gets the same map, and the tests can check it.

**Addresses don't move.** A home's address is saved, so the map is built round the addresses, not the other way round. House `i` on the map is the home whose `addressIndex` is `i`. A new map, or a redesign, moves houses about without changing anyone's address.

**One style table.** The rows of `BACKDROPS` stay, as each place's style: brick or render, colours, roofs, doors, street furniture and street life. The map says where things are. The row says what they look like.

**What a map holds:**
- buildings: footprint, storeys, which way they face, colour, door colour, roof, and which address each house is
- bands of ground running the length of the map: pavements, roads, back lanes
- plots: each house's garden behind it, hedged from its neighbours'; each shop's yard, fenced
- dressing: lamps along the pavements (one kind per town), trees in gardens and down the side streets, a few things in each garden and yard (`things`), and its green spaces, each dressed by its kind (`greens`)

## 4. Drawing a spot

`Backdrop.buildMap` builds the map round one spot:
- **The frame.** The map is built in its own frame, then turned and moved so the spot is where the room is. This is what the Court view does for the balconies round the Court.
- **Only what's near.** Buildings further than about 100 units from the spot are left out. The fog and blur hide where it stops.
- **Seen from all four sides, by rule.** Each piece of a building is sorted by where it stands from the room. Behind the room's back wall is north, in front of its edge is south, otherwise east or west. A piece is cut when it's taller above the room's floor than the sight line allows at its distance (`SIGHT`). A cut piece drops to the room's floor, onto a floor-plan cap, as walls and backdrops do now.
- **The room's own house.** It stands behind a balcony and drops when the camera's north, as before. Behind a garden, it's the whole house that drops.
- **Depth.** Everything but the ground goes into the room's depth (`OCCLUDE_LAYER`), so the room tucks in behind a neighbour's railing or fence.
- **Life.** Walkers use the room's own pavement, or its back lane.

## 5. Dunbar (milestone 1)

Dunbar is a market town of terraced houses, 150 at most. Its map is town-shaped, not rows (`dunbar()` in `shared/placeMaps.ts`):
- **The high street at its heart.** Willow Lane stands on the map as it is: its own ground, its shops, stalls, trees and pond. The main street runs on from both ends of it, lined with shops (57 in all, with a different awning colour each).
- **Blocks of terraces round it.** Houses face the streets from both sides of each block, with their gardens back to back across a lane down the middle. The rows of blocks get shorter towards the edges of town, so it's roughly round, and side streets cut through them at staggered points. 155 houses, enough for the cap.
- **A shop on the odd corner.** Now and then the house at the end of a run is a shop instead, its window stepping out to the pavement.
- **Bigger buildings in their own places:** the town hall on the main street, across the green from Willow Lane; the church in its churchyard, with a tower and spire, headstones and yews; and the school, with a bell on its roof. They're set out in `dunbar()`, so there's room for more.
- **Three sizes of house**, picked by the house's number, so neighbours vary:

  | Size | Width | Depth | Storeys | Share |
  | --- | --- | --- | --- | --- |
  | Cottage | 7 | 7 | 2 | about a third |
  | Terraced house | 8 | 8 | 2 | about a half |
  | Townhouse | 11 | 9 | 3 | the rest |

- **Every house has a front terrace.** The ground floor steps forward to the pavement with the front door in it, and the first-floor terrace sits on its roof, as the balconies already do. The playable balcony is the terrace of its own house.
- **Every house has a back garden**, hedged from the neighbours' with the same low hedge as the playable garden, down to a back lane. The gardens back onto the next street's gardens across the lane. The playable garden fills its own plot (`PLOT_GARDENS`, one per size): half a tile in from the side hedges, and a tile short of the lane (`PLOT_GARDEN_SHORT`), so its hedge stays inside the plot. The neighbours' bottom hedges stand the same distance in, so they line up with yours. Gardens made before the map take their plot's shape when they load, and anything that no longer fits goes back to the inventory (tested in `tests/rooms.test.ts`).
- **The balcony fits its terrace.** On a mapped place, a balcony's slab is just big enough for its railings (`World.buildRoom`), and the terrace step below is exactly as big. The room and the map share the margins (`SPOT_INSET`, `SLAB_MARGIN`), and the terrace is worked out from the balcony's width. Homes in places without a map keep the bigger slab their row backdrops are built round.
- **Floors.** A balcony on the map stands on its address's floor (`floorOf`): the first, in a town of houses.
- **Colours** come from Dunbar's row: brick, slate roofs, chimneys, painted doors. Next-door houses never share a colour.

**Not in milestone 1:** Willow Lane is on the map, but it is still played on its own builder (milestone 2 makes it a spot). The shops and civic buildings are scenery, with nothing inside yet. The Common Room's view is unchanged.

**The homes inside stay one design for now.** The townhouse is bigger outside than the terraced house's rooms. Bigger and smaller house shapes, matched to the map, are a separate piece of work (§8).

## 6. Milestones

1. ✅ **Dunbar's homes.** The generator, the spots for balconies and gardens, the renderer and the tests.
2. ✅ **Willow Lane on the map.** The high street becomes a spot too, with the shops' interiors facing it. The residential streets lead off it.
   - ✅ **The town round it.** Standing on Willow Lane, the map is drawn round the street in place of its old surround (`buildLane`): the green to the south, the allotments behind the shops, and the main street, its shops and the town beyond at either end. The street's coordinates are the map's, so the spot is the street's corner (`Backdrop.build`). The map leaves a hole for the street's own ground and draws none of its pieces, and the walkers are the street's own. The map uses the place's own style row, as the balconies and gardens do.
   - ✅ **The main street meets the lane.** The main street carries on Willow Lane's own pavement and road at both ends (`WILLOW_LANE_PAVEMENT`, `WILLOW_LANE_ROAD`), and the map reads the street's size from `shared/village.ts`.
   - ✅ **The shops grow in the room** (4 December 2026, §8.4). Willow Lane's buildings stand at the town's scale in the room as well as on the map, so the street, its shops and the houses round it agree. Their doors, signs, awnings and windows stay the size people are, so the shops' interiors match their frontages as before. Making the windows show the real map from inside is a separate question (§8.3).
3. ✅ **Pebble Court's block** (4 December 2026, §11). The Court, the Roof Terrace and every flat's balcony are spots on one map of the block, in two rows either side of the tram street. The Court's and the Roof Terrace's own builders have retired.
4. **The other places**, one at a time, each retiring the builder it used: Stoa-on-Sea, then the villages and farms, then the rest of Port Schelling. Port Schelling went first, on 5 December, since it needed only the block map (§10.7).

Each milestone ends with the four-view check (AGENTS.md) by day and night, in rain and snow, on the rooms it moves.

## 7. Checks

**Tests** (`tests/placeMaps.test.ts`):
- every address up to the cap has a house, and no plot stands on another, on a street or lane, or on the high street
- the high street is near the middle of town, shops line the main street and stand on the odd corner, there's one church, town hall and school, and the edge of town is narrower than its middle
- all three sizes are used, and next-door houses differ in colour
- the same map comes out every time
- every balcony fits on its house's terrace, and every garden in its plot
- a house's balcony and its garden face opposite ways, from the same house
- the things in each garden and yard stay inside its hedges and clear of each other, nothing tall stands under a garden's tree, and gardens differ
- the high street's buildings grow without their roofs meeting, and the map's own lamps keep off the high street
- every green is dressed by its kind, with its paths, things and trees on it and clear of each other; every kind of green and of tree is used; neighbouring trees differ

**In the browser:**
- `/?showroom&map=fernhollow` shows the whole map, sharp, to walk round: drag or WASD to move, the wheel to zoom, Q/E to turn. Each house shows its number, and the card opens that house's balcony or garden. Add `&x=&z=&zoom=` to open it somewhere else, such as `&x=126&z=200&zoom=0.35` for the stream.
- `/?showroom&house=balcony&place=fernhollow&building=<n>&bay=<n>` and `&house=garden-plot-<size>`, through all four views.

## 8. Open questions

1. **Homes to match the map. Decided (5 December 2026): yes, to build.** A townhouse's rooms get bigger inside and a cottage's smaller. That needs two more house designs (ground floor, upstairs, garden) and a rule for which address gets which. Old saves fit themselves to a new shape (`fitLayout`), so nothing is lost.
2. **Real neighbours everywhere. Decided (5 December 2026): yes, to build.** **Decided (5 December 2026): a player's space is made up until someone moves in, then it's real.** A neighbour's balcony, terrace or garden with nobody living there gets seeded dressing. Once a resident has the address, it shows what they've set out, as the Court's balconies already do. On a map that means every neighbour's terrace and garden. It's more to send on entry.
3. **Windows.** Indoor rooms' windows could show the map from their spot, instead of a painted view.
4. ~~**Willow Lane's scale.**~~ **Decided (2 December 2026): the shops grow. Built (4 December).** Its buildings are 1.2 times their old size (`highStreetGrowth`), so they stand level with the houses (§9.1), in the room and on the map alike. The houses stay the scale everything else is measured by. How it came out:
   - **The building grows; its fittings don't.** `house()` in `shared/furniture/village.ts` takes a `grow`. The walls, storeys, roof and chimney (and the Market Clock's tower) grow, and the front wall stays where it was. The door, sign, awning and window bays keep their size, because the doors match the room's door height and the bays match the shops' windows inside (`highStreetBuilding`). So the shops' interiors need no change, and the shops test still checks every window against its frontage.
   - **A wider footprint.** A grown building's walls are 5.7 wide, so its footprint is 6 tiles, not 5. That leaves no sliver of an alley between two buildings to walk into. The frontage slots, the street's 48 tiles and the doors' walking tiles all stay as they were; each door moved half a tile east with its building, and every one still lands on open pavement.
   - **One rule per street.** `highStreetGrowth(slots)` works out the growth from a street's slots: up to the map's storey, as far as the roofs can go without meeting. Willow Lane's buildings take it because Fernhollow is mapped. The other high streets (Chapel Lane, Mill Lane, Quay Market, Stoa Promenade) give their buildings the same `grow` when their place is mapped (milestone 4). A test checks that a street's buildings grow exactly when its place is mapped.
   - **The map draws them as they are.** `buildMap` no longer scales the street's buildings itself.
   - There was no saved layout in `server/data/location-layouts/` to check. Four views checked in the showroom by day, and at night in snow, with the map round the street.

## 9. Making the town look lived in

A visual review of Dunbar (November 2026) found the map right in layout but thin in detail. The houses are the right size, and they set the scale for everything else.

### 9.1 Done in the first pass

- **Willow Lane at the town's scale.** Its buildings were drawn at room scale, about half the houses' size. On the map they now grow towards the map's storey height (`STOREY_HEIGHT / HIGH_STREET_STOREY`), as far as their roofs can go without meeting their neighbours' (now `highStreetGrowth`). In practice that's 1.2. Each keeps its front wall where it was. The street's ground, stalls, benches, trees and lamps stay at their own size. Since milestone 2 they're that size in the room too (§8.4).
- **Hedges, not fences, between gardens.** Every house's garden is hedged from its neighbours' and from the lane, with the low hedge round the playable garden. The hedges round your own plot are left out, because the room's own hedge stands in for them. Shops' yards keep their fences.
- **A few things in every neighbour's garden.** These are picked by the plot's seed (`yardThings`): a table on the patio, a washing line, a flower border along one hedge, and at the far end a shed, vegetable beds or a compost bin. Shops' yards get bins, and now and then a stack of crates. Nothing tall stands under a garden's tree. Your own garden shows none of this, because you fill it yourself, and neighbours' gardens could later show what their owners have set out (§8.2).
- **One lamp per town.** The map's lamps are now the lamp post that stands on its high street (Willow Lane's `lamp-post`), lantern lit after dark. The map's own lamps keep off the high street, which has its own. Each place's map uses its high street's lamp as it's mapped.
- **The pond.** Willow Lane's duck pond was drawn under the grass laid beneath the map, so only its sandy edge showed, as a jagged ring. It shows now. Its outline still follows the tiles. Smoothing it to the oval it's made from is a small job for later.

### 9.2 The green spaces ✅

The green across from Willow Lane was a big empty lawn holding two stalls, a bird bath and a handful of trees. The yards behind Willow Lane's shops, the school's playground and the grass left at the ends of short runs were bare too.

**A table of green spaces.** Every kind of green space is a row in `GREENS` (`shared/placeMaps.ts`), as ground and backdrops are. Each green rect names its kind, and `dressGreen` lays out its paths, things and trees by the kind's rules, seeded by place and green so it's the same for everyone (`PlaceMap.greens`):

| Kind | Where in Dunbar | Paths | Things | Trees |
| --- | --- | --- | --- | --- |
| Village green | across from Willow Lane | two gravel paths crossing in the middle | a bandstand or a war memorial where they meet, benches facing the long path with a bin by each pair, four flower beds round the middle | oaks, limes and birches round the edge |
| Pocket park | grass left at the end of a run, or before a bigger building (any gap at least `POCKET_MIN` wide), from the pavement to the lane | a flagstone path through, if it's wide enough | a flower bed, and a bench and bin beside the path where there's room | cherries, birches and apples on alternate sides, none beside the houses' walls |
| Allotments | behind Willow Lane's shops | a dirt spine down the long way | a row of plots, each a pair of beds with a shed, water butt or compost bin at its far end; a compost corner and a shed on the other side | apples and cherries along the other side |

The churchyard and the playground belong to their buildings' plots, so they're dressed with them. The churchyard's trees are yews (`MapPlot.tree`). The school's yard has a painted court, a climbing frame and a bike shelter (`yardThings`). The rest of the churchyard (a path, a lychgate, more headstones) comes with the church (§9.4).

**Rules, so it reads from all four views:**
- Tall pieces (the bandstand, trees, sheds) keep to a green's edges or its middle. They follow the sight-line rule (`SIGHT`) like everything else, so any that would hide a room drop by its side.
- Paths are ground letters from `GROUND`, drawn as rects just over the grass, never tile staircases.
- Benches are the high street's own `park-bench`. Everything else is low-poly scenery built in `buildMap`.

**Tests:** every green rect has a kind and its dressing, and every kind is used. Paths and things stay on their green, things don't share ground or stand on a path (except the bandstand or memorial where the paths meet), and no tree stands on a path or a thing. A green's trees are kinds it takes, never two of a kind side by side. Pocket parks never stand on a plot, and there are a few round town.

### 9.3 Tree variety ✅

The map had one tree shape (a round crown on a trunk) in three greens, about one per block.

- **A tree table** (`MAP_TREES`): oak (broad and lumpy), lime and plane (tall and oval), silver birch (narrow, a pale trunk with dark marks), Scots pine (two dark tiers) and yew (one low dark cone), apple and cherry (small, round, with fruit). Each row has a crown shape, a height range, a spread, its colours, and whether it's deciduous. Deciduous trees turn with the seasons through their leaf material, as the catalogue's do. The birch and pine match the catalogue's `silver-birch` and `scots-pine`.
- **Picked by place.** Each green kind lists the trees it takes. Gardens take apples, cherries, birches and the odd pine (`GARDEN_TREES`), the churchyard takes yews, and the green takes oaks, limes and birches. Street trees, planes and limes in turn, stand down the side streets' pavements, staggered across the road. The main street's pavements are too narrow for them, and no balcony looks straight down a side street.
- **No two the same side by side.** That holds on each green, between next-door gardens, and in turn along a street. Sizes vary by seed within each kind's range.
- **More of them.** About a third of gardens have a tree (`GARDEN_TREE_SHARE`, up from 30%), and every green has trees round its edge or along its side.

**Tests:** every kind is used somewhere, some are deciduous and some evergreen, every tree's height is within its kind's range, next-door gardens never share a kind, about a third of gardens have a tree, and street trees stand on pavements and never on the high street.

**Still to do:** blossom on the cherries and apples in spring, the way leaves already turn in autumn.

### 9.4 The civic buildings

These get their proper look when they're filled out: when each has an interior or a role in the game. Until then, here's what each needs.

**Town hall** (main street, across the green from Willow Lane): it reads as a flat brown slab with a small turret.
- A hipped slate roof, or a parapet with a cornice, so it has a skyline.
- A columned porch with steps up to the door, and taller first-floor windows than the houses have.
- A clock face on every side of the turret, not just one (rule 4: never rely on one side), and a flagpole.
- Stone that's lighter and warmer than the houses' brick, with darker dressings at the corners.

**Church** (south of the main street, in its churchyard): it's stubby, and its long walls are bare.
- A taller, longer nave, with buttresses between tall pointed windows down both sides.
- A porch on the side facing the street, and a big window over the west door.
- A spire tall enough to be the town's landmark from every balcony, kept inside the sight-line rule by distance.
- The churchyard from §9.2: path, lychgate, yews, more headstones.

**School** (north of the main street): it has a bell turret and nothing else to set it apart from the houses.
- Wide, tall classroom windows in bands, and separate entrances with their own little roofs.
- The playground from §9.2, behind railings.
- A low wing to one side, so it isn't one box.

**Main-street shops** (the 57 generated ones): only their awning colours differ.
- Some kinds of shopfront: a bay window, a pub with a hanging sign, a bank in stone, a café with tables out front.
- Some roof variety: dormers, a gable to the street, the odd three-storey shop with a parapet.
- No text that only one side shows; the shopfront's shape tells you what it is.

**Willow Lane's buildings** are at the town's scale since milestone 2 (§8.4). They keep their own look.

### 9.5 The country round the town

**Built (2 December 2026): steps 1–3, and the animals wandering their fields.** `layoutCountry` in `shared/placeMaps.ts` lays it out and `PlaceMap.country` holds it. How it came out, where it differs from the plan below:
- **Rings and tracks.** A lane runs right round the town box, so every edge garden backs onto a lane. Further out come the near fields, a farm track, the middle fields, another track, and the outer fields, out to `BACKDROP_GROUND_HALF` past the town. Each strip of fields is cut along its track into parcels about 30 long, each running the strip's full depth (about 34), so every parcel's town side meets the lane or a track. Its field gate is there.
- **Roads out.** The main street now stops at the edge of town. The road out carries on its road east and west, with grass verges. The edge rows' side streets carry on as footpaths, each with a stile where it leaves the lane.
- **Corners.** The corners of the town box that the shorter rows leave become paddocks or allotments, or meadow where they're thin. Their gates are on the lane.
- **Kinds.** Each parcel picks a kind from `OUTSKIRTS`, weighted by its ring, and is never the same kind as the parcel before it. The recreation ground is the biggest near parcel beside the road out.
- **Hedgerows.** Paddocks keep hedgerows too, not post-and-rail fencing.
- **The stream.** It runs from the lane out to the edge, not right across the ring. A footbridge carries the lane and each track over it, and willows and reeds stand along it. Which side it's on, and where, is in the place's `MAPPED` row, not yet in the place's backdrop row. In Dunbar it starts behind a corner meadow, so no garden backs onto it.
- **Crops.** They change with the seasons through a new `crop` tint in `SEASON_LOOK`: green, gold, stubble, then ploughed.
- **Willows.** A new tree in `MAP_TREES`.
- **Drawing it.** `buildMap` builds what's within its usual reach. Within 75 of the room it builds crop rows, rounded hedgerows and the small things (animals, gates, reeds, benches). Further off, a field is one block of colour and its hedgerows plain boxes.
- **The animals wander.** Each paddock and pasture has a `roam`: the patch its horses, sheep or cows keep to, clear of its hedgerows, gate, shelter and trough. In the renderer each animal is its own model (`Backdrop.graze`). It grazes for a few seconds, then ambles up to 4 units to another spot in its patch, clear of the others, turning to face the way it goes. They lie still after dark. Animals in a field that would have to drop for the room stand still instead, built in with the rest. The map explorer moves them too.
- **Lanes now show.** The map's lanes used to sit under the grass laid beneath it, and the garden passers-by walked sunk into it. Lanes and tracks now sit just above the grass (`MAP_LANE_Y`), and the walkers on top.
- **Walkers keep to their strip.** Each passer-by knows where their pavement or lane ends. At an end out of view they walk off, and someone new comes on later. At an end in view they turn round, so nobody walks off the end of a street or lane through a hedgerow.
- **Defaults for the open questions below.** No neighbouring places on the horizon. The roads out stay scenery, but they're laid out at room scale. The ring reaches about where the fog closes in on a clear day.
- **Still to do.** The tractor, blossom, and weights from each place's backdrop row (step 5, with milestone 4). Also the four-view check in a real browser from an edge garden, the road out and a corner. The explorer opens anywhere with `&x=&z=&zoom=`.

**The problem.** Past the last houses, Dunbar stops at flat grass that runs out to the fog.
- The two edge rows (41 houses) have gardens that back straight onto it, with no lane behind. Their gardens look out on nothing.
- The rows get shorter towards the edges, so the town's corners are empty grass.
- The main street runs on about 30 units past the last shops and stops in the grass.
- The side streets through the edge rows end at the last garden.

Whoever stands in an edge garden, at a row's end or on the main street sees this. Later, every village and farm will be mostly this kind of land (§6, milestone 4), so it's worth building as a system rather than as Dunbar's scenery.

**The idea: a ring of countryside, laid out by rules.** Between the town's outline and an outer edge, the map gets a ring of land. Roads out of town divide it into parcels, and each parcel is a kind from a table (`OUTSKIRTS` in `shared/placeMaps.ts`), as green spaces are from `GREENS`. The map holds the parcels (`PlaceMap.country`), each with its kind, rect, hedges, trees and things, seeded by place and parcel so they're the same for everyone.

**Parcel kinds:**

| Kind | What's in it | Height | Where it goes |
| --- | --- | --- | --- |
| Paddock | grass, a field shelter, a horse or two, post-and-rail fencing | low | next to the gardens |
| Allotments | the green-space kind (§9.2), at the town's edge | low | next to the gardens |
| Recreation ground | a mown pitch, a cricket square, a small pavilion, benches round the edge | low, with a short pavilion | near town, by a road |
| Meadow | long grass and wildflowers, a footpath across, a bench | low | anywhere |
| Pasture | grass, sheep or cows, a water trough, a gate | low | the middle ring |
| Arable field | crops in rows that follow the season: ploughed in winter, green in spring, gold in late summer, stubble in autumn | low | the middle and outer rings |
| Orchard | fruit trees in a grid (apple and cherry from `MAP_TREES`), long grass | medium | the middle ring |
| Copse | a clump of oak, birch and pine, thick in the middle, with a path into it | tall | the outer ring only |
| Stream | a winding strip of water with reeds, a footbridge where a path crosses, willows | low, with taller willows | crossing the ring once, if the place's row says so |

**How it's laid out:**
1. **The outline.** Walk round the outside of the plots: the edge rows' garden ends, the row ends, and the corners where the rows step in. The ring starts there and runs out to the outer edge, about `BACKDROP_GROUND_HALF` past the town's bounds.
2. **Roads out.** The main street carries on east and west as a country road, narrowing to a lane with grass verges and hedges either side. Each side street through an edge row carries on as a footpath, with a stile or kissing gate where it leaves town. These split the ring into sectors.
3. **The soft edge.** A back lane runs behind the edge rows' gardens, as it does between every other pair of rows, so the last gardens back onto a lane and a hedge rather than straight onto a field. The town's corners fill with paddocks and allotments.
4. **Parcels.** Each sector is cut across into parcels of a field's size, roughly 20–40 units a side, by seed. Each parcel picks its kind from the table, weighted by how far it is from town: low kinds in the near ring (paddock, allotments, rec ground), the farmed kinds in the middle, copses only in the outer ring.
5. **Hedgerows.** Every parcel edge that isn't a road gets a hedgerow: taller than the garden hedge (about 1.2), darker (the backdrops' `#5f8a4a`), with a gap and a gate where a path or track goes through. Now and then a hedgerow tree (oak or birch) stands in it.
6. **The place's style.** The place's backdrop row sets its weights: a market town has more paddocks and a rec ground, a village more fields, a farm mostly pasture and arable, a seaside town dunes and the shore on one side. One table serves every place.

**Rules, so it reads from all four views:**
- **Low near, tall far.** Anything tall (a copse, a pavilion, a stand of willows) has to sit far enough out to stay under the sight line from the nearest garden (`SIGHT`), or it drops by side like everything else. The near ring holds only low kinds, so the gardens' views stay open.
- **Fields aren't ground letters.** Every letter in `GROUND` has to be laid out in a playable room (`tests/rooms.test.ts`), and nobody walks on a field. So crop rows, ploughed earth and stubble are map-only surfaces in the renderer, coloured by the season (`SEASON_LOOK`). Paths and tracks use real letters (`e`, `s`), so a future walkable lane can reuse them.
- **Seasons and weather.** Crops change through the year. Snow lies on fields and hedgerows like everywhere else. Deciduous hedgerow and copse trees turn with the leaves.
- **Life.** Sheep and cows graze the pasture, in small groups that wander slowly inside their hedges. A tractor works an arable field by day. Birds already cross the sky (`AIR_DOODADS`), and meadows get the growing-ground flyers. Animals and vehicles thin out at night and in bad weather, as street life does (`streetLife`).

**Drawing it without the cost.** The ring is far bigger than the town. Round a spot, `buildMap` builds the near ring in full and the rest as flat coloured parcels, hedgerow lines and simple trees, which the fog and blur hide. The map explorer draws it all.

**What the tests check** (`tests/placeMaps.test.ts`):
- parcels never overlap each other, a plot, a street or a green, and they cover the ring with no gaps
- every kind is used somewhere, the near ring holds only low kinds, and copses are only in the outer ring
- every edge garden backs onto a lane, and then a low parcel
- the roads out join the main street and the side streets, and every parcel can be reached by a road, a track or a footpath
- the same ring comes out every time

**Steps:**
1. ✅ The outline, the back lane behind the edge rows, and the roads out.
2. ✅ Parcels and hedgerows, with the near-ring kinds (paddock, allotments, rec ground, meadow).
3. ✅ The farmed kinds (pasture, arable, orchard) with the seasons, then copses and the stream.
4. Life: grazing animals and the tractor. ✅ The animals wander their fields. There's no tractor yet.
5. Each new map (milestone 4) picks its weights from its row, and the villages and farms are mostly ring.

**Open questions** (all decided 5 December 2026):
1. ~~**Neighbouring places on the horizon.**~~ Decided: nothing on it, as built. No camera angle reaches the horizon.
2. ~~**Walking out.**~~ Decided: the roads out stay scenery. Nothing is built past the ring.
3. ~~**How far.**~~ Decided: the ring stays where it is, about 110 past the town, where the fog closes in on a clear day.

## 10. Mapping the other places

Milestone 4 maps the other places one at a time. Much of Dunbar's work is general already: a home's balcony and garden are spots on the map (`spotFor`), `Backdrop.buildMap` draws a map in its place's own style row, and the green spaces, trees, garden things and the country ring are tables. Gardens made before a place was mapped fit their plot when they load (`server/game.ts`), and addresses never move, so mapping a place changes residents' views but nothing they own.

Three things are still Dunbar's own:
- **The plan.** `placeMap` always lays out `dunbar()`: its rows of blocks, side streets, civic buildings, green and allotments.
- **The high street.** The map puts Willow Lane at its origin by id. Every high street shares Willow Lane's pavement and road (`WILLOW_LANE_PAVEMENT`, `WILLOW_LANE_ROAD` are used by all of them), so only the id is Dunbar's.
- **The houses.** `HOUSE_SIZES` are terraces with gardens back to back. That suits Stoa-on-Sea but not the villages' cottages or the farms.

The stages below take those in turn. Port Schelling's flats are milestone 3 and the end of milestone 4: they share the country, trees and renderer, but need a generator for blocks of flats, not a town of houses.

### 10.1 Stage 1: one table of mapped places ✅

**Built (2 December 2026).** Dunbar's map comes out exactly as before.
- `MAPPED` becomes a table, one row per mapped place: its plan (a function returning a `TownPlan`: faces, streets, side streets and greens), its high street's id, and its country (the reach and stream that were in `COUNTRYSIDE`). `placeMap` and `layoutCountry` read the row, never a place's id.
- `dunbar()` is the first plan. Mapping a place means writing its plan and adding its row.
- **Tests.** The rules (a house for every address, nothing overlapping, the same map every time, balconies and gardens fitting their house, things inside their plots, greens dressed by their rules, the country covering its ring, hedged and gated) run for every mapped place. What's only true of Dunbar (one church, town hall and school, three sizes in their shares, the stream, every kind of tree and parcel) stays on Dunbar. A new test checks that every mapped place is a settlement whose high street is its own, and that unmapped places have no map.
- **Check.** A hash of Dunbar's map before and after is the same.

### 10.2 Stage 2: the country takes the place's style

§9.5 step 5, needed before a second map so Stoa's fields aren't Dunbar's.
- The parcel weights come from the place: a market town has paddocks and a rec ground, a village more fields, a farm mostly pasture and arable.
- A ring can have a **shore** side instead of fields: beach and sea out to the edge, for Stoa-on-Sea. The roads out and the lane round town stop at it.
- Tests: each place's ring uses only kinds its weights allow, and a shore side has no parcels.

### 10.3 Stage 3: Stoa-on-Sea

Painted terraces, 120 at most, so `HOUSE_SIZES` and `PLOT_GARDENS` serve as they are.
- **The plan.** Stoa Promenade at the origin, the seafront running east and west from it along the shore, and rows of terraces climbing inland behind. A smaller town than Dunbar, with fewer civic buildings: a chapel and a lifeboat station, say.
- **The promenade.** It's a quay street (26 wide, decking along its front, a railing), so the main street's edges come from its own ground, not Willow Lane's. Its buildings take a `grow` from `highStreetGrowth` and its own slots (§8.4).
- **Open question.** Today every Stoa balcony looks at the sea (the `seafront` row). On a map, only the front row does; the rest look at the street opposite and see the sea down the side streets. Is that acceptable, or should the first addresses take the sea-facing row?
- Four-view check on a front-row balcony, an inland one, a garden, and the promenade.

### 10.4 Stage 4: the villages

Upper Jhana (40) and Gwern (32): stone and riverside cottages, detached, along lanes.
- **House kinds per place.** The plan names its house sizes and shares. Cottages stand apart, with side gaps and gardens round them, so each new size needs its plot garden (`PLOT_GARDENS`) and the rooms tests that come with it.
- **The plan.** The high street (Chapel Lane or Mill Lane) with two or three short lanes off it, and mostly ring. Gwern's river runs through the village, so the stream needs to cross town, not just the ring.
- Upper Jhana's hill chapel stands on the ring's highest point, inside the sight-line rule.

### 10.5 Stage 5: the farms

Quokka Farm (12), Ribbonfarm (8) and Metis (10): farmhouses, each in its own farmyard among fields.
- **No high street.** The row's high street is optional and `PlaceMap.street` is null, as it already allows.
- **The plan.** Farmhouses spread along tracks, each with a yard, barns and its own fields. The town box is small and the ring is almost everything.
- The farmhouse's garden is its yard.

### 10.6 For every stage

- `/?showroom&map=<place>` to walk the whole map, and the four-view check by day and night, in rain and snow, on a balcony, a garden and the high street.
- The place's row backdrop builder retires for the rooms the map now covers.
- `npm test` and `npm run typecheck`.

### 10.7 Stage 6: Port Schelling ✅

**Built (5 December 2026), done first.** Pebble Court is in Port Schelling, and the block map already drew empty blocks west of the Court as "the rest of the city". So Port Schelling's flats fill those blocks, on the same map: one city (decided 5 December, §11.5).
- **Addresses don't move.** A Port Schelling flat keeps its `place` and building number. `mapBuilding` turns it into a building on the map: building `n` is wing `n % 4` of Port Schelling's block `n / 4`, and its blocks take turns the same way, nearest the Court first (`portBlock`): the quay block a column west of the Court, the inland one across the tram street from it, then the pair west of those. Its 400 flats fill `PORT_BLOCKS` (4) blocks of `FLATS_PER_BLOCK` (128); beyond them the city goes on with no homes.
- **One city.** `CITY_PLACES` lists the two places on the map, and `onBlockMap`, `balconyAt` and the renderer read it. `buildBlock` draws every building from the same seeds, by its number on the map, so a wing is the same colour from either place. Port Schelling's street flats now get everything Pebble Court's do: the building across the street dropping to the ground, the neighbours' balconies with their doors and windows, the wall set into the wing. Its back flats look into their own block's yard instead of the made-up `city-court` row.
- **Neighbours across the line.** A balcony gets the lived-in balconies near it in either place, numbered by their building on the map, so a Pebble Court flat sees its Port Schelling neighbours across the side street and the other way round.
- **Tests.** `tests/blockMap.test.ts` checks every Port Schelling address up to the cap lands on its own wing, in a block west of the Court with homes, nearest first, with scenery beyond, and that no balcony in either place meets another. `tests/rooms.test.ts` checks two flats facing each other across the side street, one in each place, see each other's balconies.
- **Preview.** `/?showroom&map=marrowgate` walks round the city from Port Schelling's first block, its buildings tagged P0 onwards; `/?showroom&house=balcony&place=marrowgate&building=<n>&bay=<n>&floor=<n>` opens a flat's balcony.
- **Still to do.** The four-view check in a real browser, by day, at night and in snow, on a street balcony on each row and a back balcony.

## 11. Pebble Court's block (milestone 3)

### 11.1 The problem

Everyone starts in a flat in Pebble Court's block, so its views are the ones most players see first. Three builders in `render/backdrop.ts` draw that block, and each makes up its own:
- **A street flat's balcony** uses the `city-street` row: a tram street with shops across it, whichever wing the flat is in.
- **A back flat's balcony** in one of the Court's four wings looks down into the real Court (`buildCourt`). A back flat in any later building sees a made-up courtyard (`city-court`).
- **The Roof Terrace** stands on the south wing, over the quay and the harbour (`buildRoof`).

So the south wing's street flats look at a tram street, while the Roof Terrace on top of the same wing looks at the harbour. The Court's wings are drawn one way from the Court and another from the Roof Terrace. As the town's houses did, the builders only agree where someone has patched them to.

### 11.2 The idea

One map of the block, made by rules (`shared/blockMap.ts`), with every flat's balcony, the Court and the Roof Terrace as spots on it. A town of houses (`placeMaps.ts`) doesn't fit a block of flats: each wing holds 32 flats, its balconies face both ways, and the wings turn round the yard. So the block has its own generator, which shares the renderer's rules (the sight line, cuts by side, depth) and its style row.

**The layout.** Blocks stand in two rows either side of the tram street: the quay row on the harbour side, and the inland row across the street from it (decided 4 December, §11.5). Along each row a side street runs between each pair of blocks, and the inland row has a street of its own behind it. Each block is four wings round a yard: north, east, south and west, which are buildings 4k to 4k + 3 of block k. Blocks take turns between the rows, column by column from the Court: block 0 (whose yard is the Court) on the quay, block 1 across the tram street from it, block 2 on the quay east of block 0, and so on. So the first homes fill both sides of the street by the Court. The blocks west of the Court's column are the rest of the city, with no homes in them. There's no cap: everyone starts here, so any building number has a block, and the map is worked out block by block (`block(k)`, `blocksBetween`) rather than listed.

**A wing.** Its upper storeys are 17 deep: a flat either side of the corridor, as now. The ground floor steps forward 4.5 on both faces (`STEP`), and the balconies stand on its flat roof, as every balcony does now. The yard is 32 square between the ground-floor faces, four bays of 8, as `buildCourt` drew it, so the Court and its neighbours' balconies came out where they were.

**Addresses don't move.** A flat's address (building, bay, side, floor) picks its wing, its face and its place along the face (`balconyAt`). A street flat and the back flat across the corridor from it share a bay, straight across the wing. The back flats in block 0 are exactly the ones that look into the Court now (`overlooksCourt`).

**What each flat looks onto:**

| | Quay row | Inland row |
| --- | --- | --- |
| North wing's street flats | the tram street, and the inland row across it | the inland street |
| South wing's street flats | the quay and the harbour | the tram street, and the quay row across it |
| East and west wings' street flats | a side street, and the next block | a side street, and the next block |
| Back flats | their own yard; in block 0, the Court | their own yard |

Each balcony faces one way. Turned round, you look past the flat's own wing (dropped to its floor plan) into its yard, with the far wing across it; that wing is 35–55 away, inside the sight line, so it stands. Only the Roof Terrace sees both ways: the quay on one side, the roofs and the yard on the other. The yards are lawns with trees, not playable, except the Court.

### 11.3 Stages

1. ✅ **The map as data** (4 December 2026). `shared/blockMap.ts`: blocks, wings, yards, and spots for every flat's balcony, the Court (block 0's yard, north-west corner) and the Roof Terrace (on the south wing's roof, its railing on the quay edge). A spot is a corner, a quarter turn and a floor height (`BlockSpot`, `onMap`), because the east and west wings face along x, which a town's `MapSpot` can't say. Tests in `tests/blockMap.test.ts`, listed below. Nothing draws from it yet.
2. ✅ **Street balconies from the map** (4 December 2026). `Backdrop.buildBlock` builds the blocks round a street flat's balcony in Pebble Court's block. It draws its own wing, the neighbouring wings and blocks in both rows, the tram street between them (rails, kerbs and lamps), the quay and the harbour, the side streets and the inland street, and a plain row of the city beyond that. Each wing is built a bay's length at a time, and each length is cut by side under the sight line, as `buildMap` does. Every balcony on every face shows its slab and railings, posts close to, panels further off, except those above yours on your own face, which would hang over the room. The ground floors along the tram street are shops with awnings, on both rows. The `city-street` row stays the style (colours, facade, trams and walkers). Facing the quay, the street life is the quay's: walkers and boats. On a side or inland street it's quieter, with no trams. Checked in the showroom on the north, south and east wings and the inland row's south wing, through all four views, and at night in snow.
   - The neighbours' balconies are bare for now. The row builder dressed them with made-up pieces, and the real ones could come with §8.2.
   - The café on the quay under the Roof Terrace is still to do (§11.5).
3. ✅ **The Court and the back balconies** (4 December 2026). Every room in Pebble Court's block is now drawn by `buildBlock`, from its spot: the Court at block 0's yard corner, every back flat's balcony on its wing's yard face. `buildCourt` has retired, and the later blocks' back flats no longer borrow the made-up `city-court` row: they look into their own yard, with its lawn and trees and the far wing across it. Block 0's yard keeps the Court's surroundings as they were: the lawn, two paths crossing beyond the room, its five trees and two lamps. From a balcony over it, the Court is drawn in its own frame below (`courtBelow`): its ground, its hedge, its pieces as they're set out, and its people as they move. The neighbours' balconies round the yard carry what they've put out, wherever they show. Each balcony drops with the stretch of wing behind it, so no railing is left hanging when its wing drops; a dropped wing shows its balconies squashed into its floor plan, as it did before. Each building now takes the place's own row for its colours, so a wing is the same colour from the street, from its yard and from the Court. A neighbour's balcony stands where the room's would: its railings line up with yours.
4. ✅ **The Roof Terrace** (4 December 2026). Drawn from its spot on the south wing's roof: the block's real roofs round it, at the terrace's own level, with their parapets parting round the terrace and the odd chimney stack; the stair tower behind its wall; the quay and the harbour below to the south; the yard to the north, with the Court as it's set out. The server now sends the Roof Terrace the Court's pieces, its people and the balconies round it, as it does a back balcony over the Court (`overCourt` in `server/game.ts`). `buildRoof` has retired.
5. ✅ **Explore it** (4 December 2026). `/?showroom&map=pebble-court` walks the whole block map, sharp and uncut (`Backdrop.buildWholeBlock`), with each wing's building number over it. The card opens any flat's balcony by building, bay, floor and side, the Court or the Roof Terrace. The town's explorer and the block's share their controls.
6. ✅ **Filling it out** (4 December 2026).
   - **The Court fills its yard.** It's 31 × 31, the whole of block 0's yard bar the step to its hedge, so it no longer sits in one corner with a lawn round it. The old 16 × 14 Court is its north-west corner, unchanged, so saved layouts still load. The rest adds a second patio, a meadow, a big pond with stepping stones, a vegetable patch, more benches, trees and lamps, and windows all along both walls. It's too big to see at once, so the camera follows the player (`followPlayer`).
   - **Every block has a roof terrace** (`roofTerraceAt`): on the south wing's roof, centred on the yard, its railing on the roof's edge, the Roof Terrace's ground and its stair tower behind. Block 0's is the Roof Terrace, with its pieces as they're set out; the others take a seeded few of the same pieces. The roofs' parapets and chimneys keep clear of them. A terrace goes altogether when its wing drops, rather than squashing into the floor plan. A room shows only its own building's terrace (a flat in a south wing, below it); the others are for the explorer, so they don't clutter the view across the street.
   - **The neighbours' balconies have walls like yours.** The wings' long faces are plain brick, and every flat's glazed door and windows are drawn at its balcony, in the same places as the room's (`windowsSeenFrom`), so the whole facade keeps the room's cadence; on your own face, the flats above you have no balcony, so a narrow window stands where their door would be. Some are lit after dark, by seed. A lived-in balcony near the room shows what its owner has set out, bare if nothing yet (the server sends those, `neighbourBalconies`). One nobody lives on gets a seeded few garden pieces (`BALCONY_DOODADS`), out on the decking clear of the wall and the door, so they aren't all bare. The room's wall is set into its wing (`BLOCK_FACE`, just behind the face plate) and drawn as the facade itself: the room keeps only its depth and the shadows on it, with its door, in lined reveals, and its windows, so nothing stands proud and the brick is continuous (5 December).
   - **From a street balcony, the building across the street drops to the ground** when the camera faces it, so the street in front of the balcony is clear. Everything else on that side drops to just under the balcony's floor, as before.

Checked in the showroom through all four views, by day and at night in snow: the Court, back balconies over the Court and in a later block, street balconies on both rows, and the Roof Terrace.

Each stage ends with the four-view check on the rooms it moves, by day and night, in rain and snow (§6).

### 11.4 Checks

`tests/blockMap.test.ts`, from stage 1:
- the same layout every time; blocks take turns between the rows, block 1 across the tram street from the Court and block 2 beside it on the quay; wings never overlap each other, their yard, another block or a street; a side street between blocks, and the rows lined up across the tram street
- each street flat looks onto what the table above says: by wing and row, the tram street, the quay, the inland street or a side street
- every address in the first six blocks has a balcony, on its own floor and its own wing, on the step in front of the storeys above, never out in the yard; no two balconies on a floor meet
- a back flat's balcony faces into its yard, a street flat's out to the street, and the two across a corridor share a bay
- the back flats that look into the Court are exactly those round block 0's yard
- the Court fits block 0's yard, against the north and west wings, and block 0 is on the quay; the Roof Terrace is on the south wing's roof (its `PUBLIC_ADDRESS` building), up at the roof, facing the quay, its railing on the edge, its wing on the quay

### 11.5 Open questions

1. ~~**What a street flat sees.**~~ **Decided (4 December 2026): two rows of blocks, either side of the tram street, taking turns.** A first draft had one row along the quay, with only shops across the tram street. Two rows put real flats on both sides, so more street flats face the tram street, the harbour stays the quay row's and the Roof Terrace's, and the layout suits a city when Port Schelling comes. Each flat's view follows its wing and row (the table in §11.2). That changes the view for some of today's street flats, which all see the tram street now.
2. ~~**Port Schelling.**~~ **Decided and built (5 December 2026): one city.** Its flats fill the blocks west of the Court on this map (§10.7). The question was: the city's 400 flats are milestone 4's last stage. They could reuse this generator with their own row, or have a different street plan, such as a harbour front with streets running back from it. Decide once the starter block is drawn.
3. **The ground floor.** Under the balconies, the step is a flat roof over the ground floor, as now. Along the tram street, on both rows, it could hold the shops that today's backdrop puts across the street, with a café on the quay below the Roof Terrace. That's scenery only, unless the shops ever open. The default for stage 2 is shops along the tram street and plain ground floors elsewhere.
