# Agent directions

Notes for coding agents (Codex, Claude and others) working on Pebble Court. The README explains the game and how to run it.

## Build every location to be seen from all four sides

Players turn the view in 90° steps (Q/E or the side buttons), so every room, outdoor area and piece of furniture is seen from all four sides. A location isn't finished until all four views read well.

How the renderer copes (`client/src/render/world.ts`):

- **Walls** drop to a short stub when they face the camera (`updateWallVisibility`). Whether a wall is cut depends only on its axis. The renderer assumes the inside faces +z for an x-axis wall and +x for a z-axis wall.
- **Tall outdoor items** fade to see-through when they stand between the camera and the point it's looking at, or in front of the player's own avatar (`updateOccluders`). This applies only outdoors, and only to items whose `height` is 1.8 or more. Clicks pass through faded items.
- **Indoor furniture** never fades. Flats rely on their walls instead.
- **Back walls** close the open sides of indoor rooms (`buildBackWalls`). Every floor edge without a real wall gets one: the south and east sides, and the inside of an L-shaped room's notch. They're scenery: they take the room's wallpaper and trim but hold no wall items and can't be clicked. They follow the same cut rule facing the other way, so they stand only when the view is turned to put them at the back. Outdoor shapes don't get them. The ones along the room's outer south and east edges can take doors (`wall: 's'` or `'e'`) and windows. On an outside side (rule 9) with no windows listed, they get windows spaced clear of corners, interior walls and doors. Upstairs, the stairwell counts as part of the room, so it isn't walled in.
- **Interior walls** (`partitions`) drop to a stub while they stand between the camera and any character, and stand back up about half a second after (`updatePartitions`). This works from all four views.
- **Backdrops** (the out-of-focus building and street round a balcony, `client/src/render/backdrop.ts`) drop by side, as walls do. When the camera is north, everything above the balcony's floor on that side drops to a floor-plan section. When it's south, the row across the way drops to its ground floor if it's tall enough to hide the balcony. See "Backdrops live in one table" below.

Rules that follow from this:

1. **Put walls only on the north and west edges.** An x-axis wall goes at `z: 0` and a z-axis wall at `x: 0`. A wall anywhere else blocks the view instead of cutting away. The `room shapes follow the rotation rules` test in `tests/rooms.test.ts` enforces it. Indoors, the south and east sides are closed by back walls (above), and a door or window can go in those along the room's outer edge: give it `wall: 's'` or `'e'`. `doorFrame` and `doorTile` (`shared/rooms.ts`) place a door on any side; use them, not a wall lookup.
2. **Close the open edges with something low.** Use a hedge, fence or the diorama base's lip, not a wall. The Court's hedge (`setRoom`) is the example to follow. Set `edge: 'railing'` for a waist-high railing instead, as the Roof Terrace and balconies do. Every side without a wall gets one, the west included. Open edges come to the front when the view turns.
3. **Make buildings and big structures furniture.** Floor items with an accurate `height` let the fade work. Set `height` to the model's real top, roof and chimney included. An under-reported height means the building never fades and hides the player.
4. **Model all four sides.** Give buildings finished backs and sides, roofs on every face, and no flat cardboard fronts. Don't rely on something visible from one side only, such as a sign's text, to tell players anything.
5. **Keep tall pieces indoors near the back walls.** Indoor furniture never fades, so an item taller than about 1.8 in the middle of a flat hides things in two of the four views.
6. **Large areas need a camera that follows the player.** Set `followPlayer: true` on the shape, as Willow Lane does, so the camera follows the player and panning reaches every corner from every view.
7. **Split a location into rooms with `partitions`, not `walls`.** The Lantern House (`shared/lanternHouse.ts`) is the example to follow.
   - A partition sits on a grid line and lists its doorway slots in `doors`.
   - It blocks walking except at those doorways (`wallBetween`), and furniture can't straddle it.
   - Keep the tiles on both sides of each doorway clear.
   - Name the rooms in `areas`. Each area can have its own `floor`, and the room card shows which room the player is in.
8. **Outdoor shapes need ground data.** Set `outdoor: true` and give every row of `ground` the shape's full width. Build `mask` with `groundMask(ground)`, so water and planting beds are drawn but nobody walks on them. The letters and their rules come from `shared/ground.ts` (see "Outdoor ground lives in one table" below). Up high, set `wind` above 1 for a windier place. Use `decorThemes` to limit which shelves an owner can place, as balconies do.
9. **Indoor shapes say which sides face outdoors.** List them in `outside` (`'n'`, `'w'`, `'s'`, `'e'`). The other sides back onto neighbours or the rest of the building. A balcony door must be on an outside side, and the tests check that every indoor shape lists its outside sides.
   - **Windows are part of the building, not furniture.** Players can't buy, place or move them: window pieces are fixtures, and `checkWall` refuses them. Copies players owned from before are bought back for their old price (`boughtBack`), from the inventory at sign-in and from the walls when the room loads (`fitLayout`).
   - Put windows in the shape's `windows`, each on an outside side: in a real wall, or in the back wall along the south or east edge. Those in real walls are kept clear like doors (`wallFixtures`). With none listed for a south or east side, its back wall is glazed automatically.
   - A window seen from outside, lit as if somebody's home (the Court's Flat Window), marks its glow part `afterDark`: dark glass by day, lit after dusk, with the city's windows.
   - Every window uses `outsideWindow` unless it names its own `def`. Pick the style that suits the building: `sash-window` in the city and towns, `casement-window` for cottages, the Cabin Window for farms, portholes by the sea.
   - **What a window shows** comes from `faces`, which says whether each outside side looks onto the street or the back. The place's backdrop row turns that into a view (`views`, `outlook` in `shared/backdrops.ts`): the street opposite, gardens and roofs, the sea, or woods and fields.
   - Windows in the wall a balcony hangs off show from the balcony, in its wall, as outside windows that glow after dark (`windowsSeenFrom` in `shared/balcony.ts`). The balcony keeps those slots clear too. A north wall reads mirrored from outside, so a window just west of the door inside is just east of it outside.
   - Give each home a window beside its balcony door, within the balcony's width. The tests check that one shows.
10. **Homes are several rooms, joined by doors that say where they lead.** See "Homes, corridors and gardens" below.

An outdoor exit that continues into scenery can use a `threshold` on its doorway. Set the edge side and the width of the ground line, keep the exit tile clear, and leave a corresponding gap in the hedge or railing. The village high streets (`shared/village.ts`) use these at the ends of the road.

Each high-street frontage gets a distinct interior ID and a paired `building` and `street` link. Keep the walking tile outside the model's doorway clear. Add or update the room's furnishings in `shared/villageInteriors.ts`. These rooms open from the street rather than having separate map pins.

Give each retail furniture piece, paid material, pet or shop garment one stock entry in `shared/shops.ts`. Prices, availability and reward sources stay in the catalogue definitions. A shop needs a public interior linked from its street and a reachable Shop Counter.

Acre can save a shared location's furniture and materials from **Debug → Edit a location**. Its JSON in `server/data/location-layouts/` takes precedence over the seeded furniture and materials when the server starts. Keep the JSON with the project and check it when a change to the code moves doors, alters the shape or changes the default furniture.

Define the shop's façade windows in `shared/furniture/village.ts` so the inside and outside use the same bays. Give each floor visible on the façade a furnished room and link two-storey shops through the stairs. Give each shop a named keeper in `shared/shops.ts` and keep their tile behind the counter clear. The counter (`SHOP_COUNTER_TILE`) stands beside the entrance, not in front of it.

### Checking a new location

- **Furniture:** open `/?showroom&theme=<theme>` and press Q/E through all four views.
- **Rooms:** walk in, and press the rotate button four times from the door and from the middle. With interior walls, also stand just behind each wall. Each time, check that:
  - the player stays visible
  - nothing tall is left solid in front of them
  - walls facing the camera are stubs
  - no unfinished back faces or bare edges show
- Register a new shared space in `PUBLIC_LAYOUTS` (`shared/rooms.ts`). The server seeds it from that list, and `tests/rooms.test.ts` automatically checks that:
  - every fixed piece and wall item fits
  - every material exists
  - the door tile is open
  - every open tile can be reached from the door

  The same file checks the shape rules for every room: rule 1, ground data, water and beds off the walkable mask, and areas that don't overlap.
- Run `npm test`, and `npm run visual` (see "Visual checks" below).

## Visual checks

`npm run visual` renders a fixed set of views (`tests/visual/views.mjs`) and compares each with its approved copy in `tests/visual/baseline/`. Run it before handing over any change to how things look, and after any change to the renderer, a backdrop, a map or a shape.
- **It's self-contained.** It starts its own Vite and a headless Edge or Chrome, with the software renderer, so the pictures match from run to run. Set `VISUAL_BROWSER` to choose a browser. Each view takes about half a minute.
- **Pictures are held still.** Every view opens with `&still` (`client/src/still.ts`): a virtual clock that moves one frame per frame, seeded dice, 11:00 on midsummer's day in clear weather unless the query says otherwise, and the room stops drawing after a fixed number of frames. Use `&still` in a preview by hand too, to see exactly what the check sees.
- **Reading the result.** `tests/visual/out/report.html` lists what changed, with this run, the approved copy and the changed pixels in red side by side, then every other view, so it doubles as a contact sheet. Exits 1 if anything changed or has no baseline.
- **Baselines stay on this machine.** `tests/visual/baseline/` and `out/` are ignored by git (they're about 10 MB, and every approval would add to the history), so the agents sharing this working tree share them, but a fresh clone starts with none: run `npm run visual`, look through the report and approve the lot. To do: decide whether to keep them somewhere shared, or clean them up for good.
- **Approving.** When a change is meant, look at the report, then `npm run visual -- --update <names>` copies the last run's pictures over the baselines. Never approve a change you haven't looked at, and say in your hand-over which views you approved and why.
- **Run a few.** `npm run visual -- city-balcony court` runs the views whose names start with those.
- **Reports come with a link.** The debug menu's "Copy a link to this view" (`client/src/ui/viewLink.ts`) copies a showroom address for what's on screen: the room with its own layout (`&layout=`, packed by `shared/layoutLink.ts`), its address, the side it's turned to, the time, season and weather. Add `&still` to it to see exactly what the visual check would.
- **Adding a view.** Add a row to `views.mjs` when a new kind of place or a new renderer path goes in, with the sides that matter (`&turn=1`…`3`), run it, look at it and approve it. Keep names stable.
- Something that animates or rolls a dice without the clock or `Math.random` (a timer, a `requestAnimationFrame` timestamp) will make its view differ between runs: read the time from `performance.now()` or `Date.now()` instead.

## Homes, corridors and gardens

A home is a set of rooms (`docs/plan-homes.md`):
- **City flats** (`shared/houses.ts: flat`) are one bay wide, on any floor from the first to the one under the roof (`floorsIn`, `Address.floor`; missing means the second). New players start in one in Pebble Court's own block (`STARTER_PLACE`, `hasFlats`); the old starter studio is retired, and a home saved with it becomes a flat when it loads (`RETIRED_SHAPES`). A street flat has its front door north onto the corridor and its balcony south over the street; a back flat (`HouseDef.back`) is the other way round, over the inside of the block. A home's `address.side` says which, and its shape follows it (`shapeForSide`).
- **Corridors** (`shared/corridor.ts`) are shared by the flats on a floor: one per floor of each city building (`corridor:<place>:<building>:<floor>`), made on first use, owned by nobody. Each flat's door is in line with that flat's front door, with the home's name on a plate. A locked home's door stays shut. The lift at the end opens the "where to?" panel, which lists the building's other floors first.
- **Houses** have a front door north (`to: 'out'`, the "where to?" panel), a glazed back door south to their garden or yard (`HouseDef.garden`), and stairs up the west wall to an upstairs (`HouseDef.upstairs`) on the same footprint. A terraced house keeps a balcony, off its upstairs.
- **The Common Room** (`shared/commonRoom.ts`) is each place's social space, made when the server starts. It's on the "where to?" panel and on the map. Each takes its place's floor and walls and a few local pieces (`LOCAL`: a stove in a village, a clock in a market town, a lighthouse lamp by the sea); rooms saved before that trade the shared pieces in once.

How the pieces fit:
- **Doors say where they lead.** Every door in a shape has a `to` (`DoorTo`): `out`, `lift`, `corridor`, `flat`, `balcony`, `garden`, `home`, `upstairs` or `downstairs`. `doorways(shape)` lists the front door and `doors`. The server turns each into a room for this home and player (`linksFor` in `server/game.ts`) and sends them with the room (`RoomSnapshot.links`, `shared/links.ts`). The HUD's buttons, clicks on doors, `useLink` and `walkThrough` (`client/src/ui/doorway.ts`) and the arrival door (`arrivalDoor`) all read the links. Add a new kind of door by adding it to `DoorTo` and to `linksFor`, not by checking room ids in the client.
- **A home's other rooms** (`annexOf`, `annexIdFor` in `shared/balcony.ts`) are its balcony, garden and upstairs. Each is owned with the home, visited on its terms, hidden from the directory, made the first time anyone goes in (`newAnnex`), takes the home's address, and is packed up by `rehouse`.
- **Stairs** are a shape's `stairs` (`{ x, z, dir }`, the tile in front and the way they climb) plus a door with `wall: 'stairs'`. Downstairs they block their three tiles. Upstairs, `down: true` makes the same tiles a stairwell open to the floor below, and you arrive on the landing beyond the top step (`stairLanding`). Keep the stairs against a real wall: they're tall, and they drop with it.
- **Gardens** are outdoor shapes with `backdrop: 'garden'`: a ground-level backdrop (`level: 'ground'`) with the house behind and the neighbours' gardens either side. A place's row names its garden view in `garden`, and the garden borrows the place's bays and facade.
- **Redesigning a room is safe.** `fitLayout` places every saved piece again, in order, whenever a room loads. Anything that no longer fits goes back to the owner's inventory, with whatever stood on it. So when a shape changes, check the old layout still loads (`a home saved before its redesign...` in `tests/rooms.test.ts`); there's no migration to write.
- **Previewing.** In the showroom: `&house=home-flat-back`, `&house=corridor`, `&house=common-room`, `&house=upstairs-cottage`, `&house=garden-cottage&place=thistle-end`, and `&house=balcony&place=marrowgate&side=back` for a back balcony.

## Outdoor ground lives in one table

Every kind of outdoor ground is a row in `GROUND` in `shared/ground.ts`. Grass, meadow, cobbles, flagstones, gravel, dirt, decking, sand, water, stepping stones, flower beds and vegetable patches are all there. Each row sets the rules:
- whether people can walk on it
- how often puddles gather
- whether grass and insects grow there
- whether it's water, and whether that water has stepping stones
- whether its soil is drawn raised

The mask, the renderer and the weather all read these rules. Never check a ground letter by hand. Ask the table, with `groundAtTile(shape, x, z)` or `GROUND[letter]`.

- **Laying out an area.** Write its `ground` rows in letters from the table, and set `mask: groundMask(ground)`. Don't list walkable letters yourself.
- **Adding a kind.** It takes three steps:
  1. Add its letter to `GroundKind`.
  2. Add a row to `GROUND`.
  3. Add a texture recipe to `groundTexture` in `client/src/render/textures.ts`. The build fails if a kind has no recipe.
- **What the tests check.** `tests/rooms.test.ts`:
  - checks the table's rules: only water with stepping stones is walkable, puddles only form where people walk, and raised soil isn't walked on
  - checks every area's letters and mask against the table
  - fails if a kind isn't laid out in any area, so put each new kind somewhere

## Backdrops live in one table

A balcony is a small roof terrace: a flat's on its own floor (`Address.floor`), a terraced house's on its first floor, off the upstairs (`HOUSE_BALCONY_STOREY`). It sits on the flat roof of the storeys below, which step forward to its edge, with the neighbours' terraces either side and the street (or gardens, the seafront, or fields) below. That scenery is a backdrop: a row in `BACKDROPS` in `shared/backdrops.ts`, named by each settlement's `backdrop`. A row sets:
- the building: storeys, bays, depth, and how often side streets come
- the facade's brick or render, colours, doors, roof and chimneys
- the `bands` in front, each with a ground letter from `GROUND`
- lamps, trees and tram rails
- what's across the way, and the street life

The renderer builds it, blurs it more the further each pixel is from the room, and draws it under the room. It's scenery: nothing in it is clicked, walked on, saved or sent.

- **Addresses.** Every home has an `address` (`place`, `building`, `bay`, and for a flat its `side` of the block and its `floor`), saved on the record and copied to its balcony, garden and upstairs. Where homes are flats, a building fills every floor, lowest first, and both sides before the next (`sidesIn`, `floorsIn`). A flat's floor sets how far down the street is in its balcony's backdrop, and how far the camera may pan to look down to it (`panLimit` in `shared/camera.ts`).
  - The address picks the view: the building's colour, its neighbours' heights, the shops opposite, where the side streets fall, and the seeds for everything else. No two homes in a place share an address, so no two residents see the same view.
  - `rehouse` gives a new address in the new place, and with it a fresh balcony and garden. Everything in the old home's rooms goes back to the inventory.
  - A back flat's balcony looks onto its row's `back` backdrop (the inside of the block); a garden onto its row's `garden` backdrop, at ground level.
  - Homes saved before addresses get theirs when the server starts, oldest first.
  - Treat addresses like other saved IDs: never renumber them.
- **Seen from all four sides.** Anything above the room's floor that could stand between the camera and the room goes in a cut group (`n`, `s`, `e` or `w`) and drops when its side faces the camera: north and south on the camera's north-south lean, east and west on its east-west lean. Everything else must stay under the sight line: something `d` tiles from the balcony may stand about `0.92 × d` above its floor (`SIGHT`). The renderer applies this to the far rows and the row across the way. Keep the neighbours' terrace dressing under 1.1 tall.
- **Fitting the room.** The neighbours' terraces copy the room's own slab (the diorama base, passed in as `base`) and railings, so change them together. Your row is also written into the room's depth (`occlude`, on `OCCLUDE_LAYER`), so anything new built round the terrace should go in the `near` kit or the north cut group, or the room will be drawn over it.
- **Shared places.** A shared outdoor place names its own row in the shape's `backdrop` and stands at an address in `PUBLIC_ADDRESS` (`shared/rooms.ts`). The Court (`enclosed`: block 0's yard on the block map, with a wing of flats on every side, each wing one of the block's buildings) shows its neighbours' real balconies, which the server sends with it (`neighbourBalconies`, `RoomSnapshot.neighbours`). Every room in the block gets the lived-in balconies near it the same way (`BALCONY_DRESSING_REACH`), and so does a balcony or garden in a place drawn from a row, from its neighbours along the row (on a terrace beside the room, only pieces up to `NEIGHBOUR_DRESSING_TOP`; preview with `&neighbours`). The rule everywhere: a player's space seen from another room is made up until someone lives there, then it shows what they've set out, bare if nothing yet. It works the other way round too: a back flat in one of its four wings (`overlooksCourt`) looks down from its balcony into the real Court, with its pieces as they're set out and its people (`RoomSnapshot.court`, then a `court.people` push each second while anyone moves). That balcony gets the Court's row without its `level`, so it's still a balcony; its own wing stands flush above it, so nothing hangs over the room. The Roof Terrace gets the Court's pieces, people and balconies too (`overCourt` in `server/game.ts`). Preview with `/?showroom&house=balcony&side=back&building=2&bay=1`. The Roof Terrace (`level: 'roof'`) sits on the south wing's roof, among the block's roofs, over the quay. Nobody owns a shared place, so the server refreshes its layout and address from the code on every start (`ensurePublicRoom`). Preview with `/?showroom&house=court` and `&house=rooftop&building=2`. See `docs/plan-outdoor-backdrops.md`.
- **Adding a backdrop.** Add its id to `BackdropId` and a row to `BACKDROPS`, and name it from a settlement or a shape. Anything new it needs to draw goes in `streetThings` (`render/backdrop.ts`), behind a check of the row's fields, not its id, where you can.
- **The way out.** A balcony is reached through a glazed door with `to: 'balcony'` (see "Homes, corridors and gardens" above).
  - Walking through any door runs `walkThrough` (`client/src/ui/doorway.ts`): walk to the door, swing it open, step in, freeze the room as a picture, load the next room, then cut the picture away with a doorway-shaped opening as the camera draws back from the door. A glazed door open shows a lit passage behind it (`buildBeyond`).
  - You arrive through the door that leads back where you came from (`arrivalDoor`).
- **Previewing.** Open `/?showroom&house=balcony&place=<settlement>`. Add `&building=3&bay=0` for another address, `&floor=4` for another floor, `&time=21:30` for night, or `&weather=snow`. The debug menu's Backdrop section shows it sharp, to check the geometry, and so does `&backdrop=sharp` (or `&backdrop=off`). At Full detail the backdrop casts and takes shadows from the room's sun, and its cuts start in place when a room loads, as the walls do.
- **Settings.** The backdrop follows Weather detail. Full draws it at half resolution with street life, Light at a third, and Off keeps the scenery but empties the street.
- **What the tests check.** `tests/backdrops.test.ts` checks:
  - every place resolves to a backdrop, and every backdrop is used
  - the rows' colours and ground letters are valid
  - addresses are unique up to each place's cap, and freed ones are reused
  - next-door buildings differ in colour
  - the ground reaches past every view (`backdropReach`)
  - street life thins at night and in bad weather

  `settlements` and `saves` check addresses on the server.

## Places are mapped, one at a time

A place with a map (`shared/placeMaps.ts`, `docs/plan-place-maps.md`) has every house, street, garden and lane laid out by rules, the same for everyone. A home's balcony and garden are spots on it (`spotFor`): the balcony on the first-floor terrace on its house's front, the garden behind the same house. The renderer builds the map round the spot (`Backdrop.buildMap`) instead of a row's made-up street, and cuts each piece by rule: by its side of the room, if it's taller above the floor than `SIGHT` allows at its distance. House `i` is the home whose `addressIndex` is `i`, so never renumber either. Dunbar is mapped, with three sizes of house (`HOUSE_SIZES`); its gardens fill their plots (`PLOT_GARDENS`). Neighbours' gardens are hedged like the playable one and get a few things by seed (`MapPlot.things`), which your own garden leaves out. A map's lamps are its high street's lamp post, one kind per town, and its high street's buildings grow to the houses' scale, in the room as on the map: give each a `grow` from `highStreetGrowth` (`shared/furniture/village.ts`) when its place is mapped, and never before; a test checks the two agree. The walls, storeys and roof grow; doors, signs, awnings and window bays stay the size people are, so the interiors still match. A high street on its place's map (Willow Lane) is a spot too: the town is drawn round it, with a hole for the street's own ground. Green spaces are rows in `GREENS` and trees rows in `MAP_TREES`: add a kind there, never by hand in the renderer, and keep neighbouring trees different kinds. Round the town is its country (`layoutCountry`, `PlaceMap.country`): a lane all round, two farm tracks, the road out and footpaths, and hedged parcels, each a kind from `OUTSKIRTS` weighted by its ring. Only low kinds go next to the gardens, and copses only by the edge. Each parcel has a gate onto the lane or a track. A place's reach and stream are in its `MAPPED` row. Add a parcel kind to `OUTSKIRTS`, and a crop's seasons to `SEASON_LOOK.crop`. Walk round a map with `/?showroom&map=fernhollow`, adding `&x=&z=&zoom=` to start elsewhere. The other places still use their rows until their milestone; a new map is a plan (a `TownPlan`, laid out round the place's high street) and a row in `MAPPED` (docs/plan-place-maps.md §10), and the rules in `tests/placeMaps.test.ts` check, for every mapped place, that every address has a house, nothing overlaps, and each balcony and garden fit their house. Pebble Court's block has a map of its own, because a block of flats isn't a town of houses (`shared/blockMap.ts`, docs/plan-place-maps.md §11). It's two rows of blocks either side of the tram street, the quay row and the inland row, taking turns from the Court's block, and it's open-ended, worked out block by block (`block(k)`, `blocksBetween`). A flat's balcony is a `BlockSpot` (a corner, a quarter turn and a height, `balconyAt`), and so are the Court and the Roof Terrace (`courtSpot`, `rooftopSpot`). Every room in the block is drawn from its spot by `Backdrop.buildBlock`; anything it adds to a wing goes through its `piece`, which cuts it by side under the sight line, and a balcony drops with the stretch of wing behind it. Pass `building` for a building, so that from a street balcony the one across the street drops to the ground and leaves the street clear, and `onTop` for anything standing on a roof, so it goes with the roof instead of squashing into the floor plan. The Court fills block 0's yard (31 × 31, the old 16 × 14 Court its north-west corner, so keep that corner's layout). Every block has a roof terrace on its south wing (`roofTerraceAt`), laid out as the Roof Terrace, which is block 0's. A room draws only its own building's terrace; the explorer draws them all. A balcony's wall is set into its wing (`BLOCK_FACE`, just behind the wing's face plate) and drawn as that facade: the room keeps the wall's depth, its shadows, its doors and its windows, and the brick is the wing's (`Backdrop.facadeIsWall`), and the neighbours' balconies copy it, with the door and the flat's windows where the room has them (the wings' long faces are otherwise plain, so every window is a real flat's), and a seeded few pieces from `BALCONY_DOODADS` where nobody lives. Walk round the block with `/?showroom&map=pebble-court`. Pebble Court is in Port Schelling, and Port Schelling's flats fill the blocks west of the Court on the same map (`CITY_PLACES`, `mapBuilding`, `portBlock`): their addresses keep their place and building number, and `mapBuilding` turns them into buildings on the map. Anything that compares an address with a wing goes through `mapBuilding`, and the renderer draws every building from the same seeds whichever place the room is in. Walk round Port Schelling with `/?showroom&map=marrowgate`. `tests/blockMap.test.ts` checks the layout and what each wing looks onto.

## Air doodads live in one table

Butterflies, bees, dragonflies, moths, fireflies, robins and passing flocks of birds are air doodads, defined in `AIR_DOODADS` in `shared/airDoodads.ts`. Each kind sets:
- how common it is in each season
- whether it flies by day or by night
- whether it lives over growing ground, over water, or in the open sky
- whether it loops over its own patch or now and then crosses the whole room (`flight`)
- whether it's `hardy`: out in the snow, as the winter birds are
- how high it flies

`airPresence` combines the real season, the time of day and the weather: rain keeps everything in, and snow keeps all but the hardy in. The renderer, `client/src/render/airDoodads.ts`, gives each kind its wings, body and flight. Each patch of growing ground gets a day flyer, a night flyer and, on every other patch, a robin. Each patch of water gets a dragonfly, and each outdoor room gets one flock that crosses the sky from a different corner each time. They're scenery: nothing is saved or sent.

- **Adding a kind.** Add it to `AirKind` and `AIR_DOODADS`, give it a look in the renderer, and add it to the day or night rotation there.
- **What the tests check.** `tests/weather.test.ts` checks that:
  - day flyers sleep at night and night flyers sleep by day
  - rain keeps everything in
  - in winter, only hardy kinds are about, and some are
  - something lives over the water
- **Previewing.** Use `?date=YYYY-MM-DD&time=HH:MM` in the showroom, for example `/?showroom&house=court&date=2026-07-15&time=23:00` for a summer night's fireflies.

## Natural parts stay rounded

The low-poly style facets every part except natural ones. Give `role: 'natural'` to each part that grows or comes from the ground: leaves, stems, trunks, branches, flowers, fruit and soil.

- **Mark parts, not whole items.** A pot, planter box or vase is made, not grown, so it keeps its own role and gets faceted. Only the plant in it is natural.
- **Use the helpers.** `fronds()` (`shared/furniture/parts.ts`) and the Court's `flowers()` set the role for you.
- **Leave out imitations.** Embroidered, printed or carved plants are fabric, paper or wood. The Meadow Mat's daisies are an example.
- **The test checks foliage.** A test in `tests/finishes.test.ts` fails if a part with `t: 'leaf'` isn't natural. It doesn't catch trunks, flowers or fruit, so mark those yourself.
- **Finishes skip natural parts.** Never add `'natural'` to a finish's `roles`.
- **Check it in the showroom.** Open `/?showroom&style=lowpoly` and turn the item through all four views. The plant should read as soft against the faceted furniture.
- **Leaves turn with the real seasons outdoors.** Mark a tree or bush `deciduous: true` if it drops its leaves, as the plane tree, silver birch, bramble and hydrangea do (`shared/furniture/trees.ts`). Its `t: 'leaf'` parts then go orange in autumn and bare in winter. Other leafy outdoor items, such as the Scots pine, holly and box, are evergreen and shift only slightly. Indoor plants stay green. The colours live in `SEASON_LOOK` in `shared/seasons.ts`. Preview a date with `?date=YYYY-MM-DD`.

## Colours go through the palette

The game draws in the Lamplight & Plum palette (`docs/plan-palette.md`, `shared/palette.ts`). The renderer applies it to saved colours at draw time.

- **In the renderer,** draw catalogue and scenery colours through `tone()` (parts and materials) or `paletteTone()` (avatars, finishes, backdrop), both in `client/src/render/style.ts`. A raw hex handed straight to a material skips the palette.
- **In the interface,** use the tokens in `styles.css`. Add new tokens to `:root` and add new text colour pairs to the 4.5:1 contrast check in `tests/palette.test.ts`.
- **Skin is never remapped,** and neither are the gilded colours (`GILDED`).
- **A dusk colourway for one item** goes in `DUSK_ITEM_COLOURS`, which swaps part colours by item id. The starter sofa and rug and the Upper Jhana chapel use it.
- **The gilded tier** (gold leaf and lapis on vellum, the `.gilded` class) is for rare things only: minigame prizes, quiz results and the chapel. Keep it rare.
- **Microcopy** may carry one community in-joke per screen at most, and it has to read fine to someone who doesn't get it.

## Writing in-game text

Every button, toast, error, blurb, item description and sign follows [docs/house-style.md](docs/house-style.md). In short:
- Warm, plain and a bit wry, for a smart 30-year-old who may never have heard of TPOT. British spelling, sentence case, curly apostrophes.
- True, kind, useful and well-timed. Errors say what happened and what to do.
- At most one community in-joke per screen, never on safety, money or first-run screens, and never naming real people.
- Numbers come from the rules (constants such as `PET_LIMIT` and `KICK_BAN_MINUTES`), never hand-written.

## Writing quizzes

Personality quizzes live in `shared/personas/` and trivia in `server/data/trivia/`. Every new or edited quiz must meet the style guide in section 4 of [docs/plan-quizzes.md](docs/plan-quizzes.md). In short:
- Write for a smart 30-year-old: plain and warm, never pretentious or babyish.
- Personality answers describe behaviour, not the result's imagery: no snow in the Winter answer. Every option is a fair pick, with no obviously better answer.
- Trivia is pub-quiz hard, with believable wrong answers and checked facts.
- Run the review steps in section 4d before handing a quiz over.
- List every new quiz in the plans before handing it over: a row with its quality and rewards ratings in section 2 of `docs/plan-quizzes.md` (or its trivia table), and its keepsakes in `docs/plan-quiz-rewards.md`. Update the counts at the top of both. A quiz that isn't listed hasn't been reviewed.

Outcome IDs are permanent. If a quiz feeds Kiki & Bouba or Wordcel vs Shape Rotator (`shared/quizCombinations.ts`), check the vote table in section 3 of the plan whenever an outcome's meaning changes.

## Adding a minigame

Tag table furniture with `table: true` and set `surface` to the real tabletop height. Reversi, Go and Chess can be set out on any tagged table when a player is seated next to its footprint. A new table game adds its id to `BoardGameId` and `BOARD_GAMES` (`shared/commonRoom.ts`); the server checks every other game on the table through that list. Use the tag on tables with a usable playing surface. Shelves and display stands can have a `surface` for decorations without being game tables.

A new game needs three pieces:
1. **A listing in `shared/minigames.ts`.** Give it rules, a `winRule`, and a `card()` that writes the Play text from those rules. Never hand-write numbers into instructions.
2. **A server module in `server/minigames/`,** registered in `index.ts`. Keep its sessions in a `SessionStore`, so the shared lifecycle applies: one live session per player, paid once, swept after expiry, and released on disconnect. Pay through `grant()`.
3. **A screen,** registered in `client/src/games/registry.ts`.

The prize is a keepsake with `source: game('<id>', label)`, and its label quotes the winning threshold. `tests/minigames.test.ts` checks that the listing, the handlers and the prize agree.

## Werewolf and the post

Werewolf is the party game hosted in a room (`docs/plan-werewolf.md`). An evening game plays out in the room in minutes; a slow game gives each day a real 24 hours, takes night orders during the day, and at dusk runs the vote, then the night, then posts everyone a letter.

- **Rules live in `shared/werewolf.ts`.** Roles are rows in `ROLES` (side, night action, team, count, card), and nothing else names a role. Timings are `WEREWOLF_TIMINGS`. The engine functions take `now` and an `rng` and never read the clock themselves, so tests replay games exactly.
- **`viewFor` is the only way game state reaches a client.** It strips roles, orders and the seer's answers the viewer isn't entitled to. Don't send a `WerewolfGame` anywhere else.
- **The server (`server/werewolf.ts`, `WerewolfHall`)** saves each change with its letters and any keepsake in one transaction, runs every game's clock from the once-a-second tick, and catches up on missed deadlines at start-up. `server/game.ts` checks who's asking and where they stand: hosting is for your own home, a Common Room, the Court or the Roof Terrace; joining means being in the room; a block either way keeps two players out of the same game.
- **Evening games use room chat as the village channel.** `roomChatBlock` hushes players at night and once they've left; wolves and the graveyard talk in the panel.
- **The post (`shared/post.ts`, `server/post.ts`)** is general: any feature can send a player a letter. Letters show as a stack on the mat inside your front door (`World.setDoormat`) and open from the envelope on the HUD. Write `{at}` in a line for a time the reader sees in their own zone. Players write to each other too (`post.send`): to any resident by name, within `POST_PER_DAY` and `POST_PER_PERSON_PER_DAY`. A block either way stops letters both ways and hides the blocked writer's letters, and a player letter can be answered, reported or its writer blocked from the letter itself. A letter can be a postcard (`POSTCARDS`: saved ids, never rename one), which holds `POSTCARD_TEXT_MAX`. Owners pin letters and postcards to a Pinboard (`PINBOARD`, sold at the Chapel Lane post office) in their own room: each pin is a copy kept on the wall item (`PlacedWallItem.pins`, up to `PIN_LIMIT`), visitors read it by clicking the board, and `client/src/render/pinboard.ts` draws the notes. `tests/post.test.ts` covers it.
- **In the room,** `client/src/games/werewolfStage.ts` drops night over an evening game's night (`setGameNight`), shows players who've left as see-through figures (`World.setGhosts`), and puts vote tokens over heads.
- **Keepsakes** come with the first counted win and at each total in `WEREWOLF_MILESTONES` (5, 10, 50), counted in `UserData.werewolfWins`. A milestone prize is listed on the game (`MinigameDef.milestones`), and `tests/minigames.test.ts` checks its label quotes its total.
- **What the tests check.** `tests/werewolf.test.ts`: the deal for every size, no leaks through `viewFor`, both speeds' flow, ties and "nobody", the dusk order, private letters and reminders, quiet players, restart catch-up, and the keepsake paying once.

## Tests

- Tests live in `tests/*.test.ts`:
  - `rules`: catalogue, placement, economy and quizzes
  - `rooms`: shapes, doors and links, corridors, houses' gardens and stairs, Common Rooms, and `fitLayout`
  - `weather`
  - `minigames`
  - `pets`
  - `wardrobe`
  - `finishes`
  - `settlements`: resident caps, moving in, and addresses
  - `saves`: old saves still load, sign-in settles each player's rewards, and old homes get addresses
  - `backdrops`: the backdrop table, addresses and street life
  - `placeMaps`: maps of places, their houses and the spots on them
  - `daytime`, `renderStyle`
  - `fit`: how things fit on screen, by rule: every door's leaf fills its frame and linings (`doorModel`), a balcony's wall is flush with its facade (`BLOCK_FACE`, `FACE_PLATE`), and nothing round a room left standing hides its floor from any of the four views (`cutSide`, `cutDrops`, against `cameraDirection`'s real sight lines). Build scenery cuts through `cutSide` and doors through `doorModel`, so the tests see them
  - `palette`: dusk partners, skin, and interface contrast
- Shared fixtures are in `tests/helpers.ts`. Use them rather than writing new ones:
  - `emptyLayout`, `testUser` and `addPlayer` for rooms and saved players
  - `signIn` to connect a player to a `Game` over a fake socket
  - `legacySave` for a real save from before the content expansion
  - `assertUniqueIds`
- **Keep old saves loading.** Treat saved IDs (furniture, materials, styles, colours, garments, finishes, quiz outcomes) as permanent. When you add a field to a saved record, give it a default for records that don't have it. `tests/saves.test.ts` fails if an ID in `legacySave()` disappears. Don't regenerate the fixture to make that test pass.
- Test rules, not content. Work out prices, bonuses and counts from the definitions, and don't hard-code a number that changes whenever someone moves a bench.
- A test should be able to fail. Before relying on a new one, break the code it guards, check that the test fails, then put the code back.

## Working alongside other agents

Several agents often share this working tree at once. Re-read a file before editing it, and never revert changes you didn't make. When you change a shared file (`world.ts`, `game.ts`, `types.ts`, `hud.ts`), tell any other active sessions what you added.
