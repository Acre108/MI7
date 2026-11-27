# Agent directions

Notes for coding agents (Codex, Claude and others) working on Pebble Court. The README explains the game and how to run it.

## Build every location to be seen from all four sides

Players turn the view in 90° steps (Q/E or the side buttons), so every room, outdoor area and piece of furniture is seen from all four sides. A location isn't finished until all four views read well.

How the renderer copes (`client/src/render/world.ts`):

- **Walls** drop to a short stub when they face the camera (`updateWallVisibility`). Whether a wall is cut depends only on its axis. The renderer assumes the inside faces +z for an x-axis wall and +x for a z-axis wall.
- **Tall outdoor items** fade to see-through when they stand between the camera and the point it's looking at (`updateOccluders`). This applies only outdoors, and only to items whose `height` is 1.8 or more. Clicks pass through faded items.
- **Indoor furniture** never fades. Flats rely on their walls instead.
- **Interior walls** (`partitions`) drop to a stub while they stand between the camera and any character, and stand back up about half a second after (`updatePartitions`). This works from all four views.

Rules that follow from this:

1. **Put walls only on the north and west edges.** An x-axis wall goes at `z: 0` and a z-axis wall at `x: 0`. A wall anywhere else blocks the view instead of cutting away. The door's first step (`Game.enter`) relies on the same rule. The `room shapes follow the rotation rules` test in `tests/rooms.test.ts` enforces it. If a location needs an enclosed south or east side, change the wall model and that test first.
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
- Run `npm test`.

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

## Air doodads live in one table

Butterflies, bees, dragonflies, moths and fireflies are air doodads, defined in `AIR_DOODADS` in `shared/airDoodads.ts`. Each kind sets:
- how common it is in each season
- whether it flies by day or by night
- whether it lives over growing ground or over water
- how high it flies

`airPresence` combines the real season, the time of day and the weather (rain and snow keep everything in). The renderer, `client/src/render/airDoodads.ts`, gives each kind its wings, body and flight, and flies it in a small loop over its own patch. Each patch of growing ground gets a day flyer and a night flyer, and each patch of water gets a dragonfly. They're scenery: nothing is saved or sent.

- **Adding a kind.** Add it to `AirKind` and `AIR_DOODADS`, give it a look in the renderer, and add it to the day or night rotation there.
- **What the tests check.** `tests/weather.test.ts` checks that:
  - day flyers sleep at night and night flyers sleep by day
  - rain keeps everything in
  - nothing flies in winter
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
- **Leaves turn with the real seasons outdoors.** Mark a tree `deciduous: true` if it drops its leaves, as the Court's plane tree does. Its `t: 'leaf'` parts then go orange in autumn and bare in winter. Other leafy outdoor items shift only slightly, and indoor plants stay green. The colours live in `SEASON_LOOK` in `shared/seasons.ts`. Preview a date with `?date=YYYY-MM-DD`.

## Adding a minigame

A new game needs three pieces:
1. **A listing in `shared/minigames.ts`.** Give it rules, a `winRule`, and a `card()` that writes the Play text from those rules. Never hand-write numbers into instructions.
2. **A server module in `server/minigames/`,** registered in `index.ts`. Keep its sessions in a `SessionStore`, so the shared lifecycle applies: one live session per player, paid once, swept after expiry, and released on disconnect. Pay through `grant()`.
3. **A screen,** registered in `client/src/games/registry.ts`.

The prize is a keepsake with `source: game('<id>', label)`, and its label quotes the winning threshold. `tests/minigames.test.ts` checks that the listing, the handlers and the prize agree.

## Tests

- Tests live in `tests/*.test.ts`:
  - `rules`: catalogue, placement, economy and quizzes
  - `rooms`
  - `weather`
  - `minigames`
  - `pets`
  - `wardrobe`
  - `finishes`
  - `settlements`: resident caps and moving in
  - `saves`: old saves still load, and sign-in settles each player's rewards
  - `daytime`, `renderStyle`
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
