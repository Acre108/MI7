# Braken Court

Play one evening shift of **Duty Officer** at a sheltered housing court. Walk the flats yourself in Pebble Court’s angled view, radio Mara Bell and Idris Hall, and bring June Foster and Paul Tate back to the duty desk.

On Windows, double-click **Start Braken Court.cmd**. From a terminal with Node 22.13 or newer, run `npm ci` and `npm run dev`, then open the local URL printed by Vite. The shift runs in the browser and saves on this device.

![The duty officer on Braken Court’s landing with the team radio available during play](docs/braken-court.png)

1. Take the shift from the courtyard briefing.
2. Walk with WASD or the arrow keys, or tap a clear floor tile. Q/E turns the view and the wheel zooms. The camera buttons also work on touchscreens.
3. Press 1 for Mara or 2 for Idris, or tap their radio button. Choose a flat, recall the officer, or order an escort once they arrive. You can walk while giving orders. To help in person, approach a resident, press F or tap the escort prompt, then lead them back to the desk. Grey Water rises around one occupant and recedes in an empty or shared flat.
4. Bring both residents back and let the water fall to 250 mm or below. Request relief to hand over early. At 1,700 mm the relief team takes over automatically.

In the main shift you can take a statement, sample the damp or leave a logging probe in a flat. If you request an ambulance, arrange side access and bring the resident to the desk for handover. Sign your finding to open the morning debrief. The archive keeps your evidence and radio traffic, and any leave you agree affects the next watch. An open case returns as a follow-up with its evidence and tide marks. Select **Play short induction** at the first briefing for the original single-shift exercise.

This branch combines Pebble Court’s settlement layouts, models, pathfinding and weather renderer with a browser adaptation of the Godot Duty Officer prototype’s Grey Water rule, dispatch, movement, damp readings, escort and handover. The scenario covers two flats and one shift. The original Pebble Court game runs with `npm run dev:pebble` and `/?pebble`.

Run `npm test` for the rules and `npm run build` for the production browser bundle in `dist/`.

The [Duty Officer conversion plan](docs/plan-duty-officer-conversion.md) covers the remaining sites, incidents, agency management and seven-shift winter.

## Pebble Court

A small, cosy, browser-based social game. Players decorate their homes, drop in on the neighbours, chat in speech bubbles and leave notes on each other's pinboards. Browse the catalogue to find furniture and materials, then visit the shop that stocks them. Play quizzes and games to earn **pebbles** and keepsakes.

Everything you see is built in code: the furniture is assembled from rounded primitives, the textures are drawn on canvases, the sounds are synthesised, and the icons are hand-written SVG paths. There are no external art, audio or font CDNs. Nunito is bundled from npm.

![Two players chatting in a flat](docs/screenshot-chat.png)

## Running it

You need **Node 22.13 or newer**, because the server uses Node's built-in SQLite (`node:sqlite`) and needs no native modules.

```bash
npm install
npm run dev:pebble   # game server on :8787 + Vite on :5173
```

Open <http://localhost:5173/?pebble>, create an account, pick where to live on the map of the Commons, and you'll land in your own flat with a starter set of furniture and 200 pebbles. To see two players together, open a second browser profile or a private window, make another account, and open the **Map** to visit them.

| Command | What it does |
| --- | --- |
| `npm run dev` | Server (auto-restarts on change) and Vite dev server, side by side |
| `npm run build` | Typecheck everything, then build the client into `dist/` |
| `npm start` | Production mode: one server on :8787 serving `dist/`, the API and WebSockets |
| `npm test` | Rules and economy tests (`node:test` via tsx) |
| `npm run typecheck` | TypeScript only |

Environment variables: `PORT` (default 8787) and `DB_FILE` (default `data/pebble-court.db`). Delete the database file to start the block afresh. `WEATHER_SEED` gives a deployment its own sky (default `pebble-court`), and `WEATHER_HEMISPHERE=south` flips the seasons.

To offer opt-in Werewolf email alerts, set `WEREWOLF_RESEND_KEY` to a sending API key, `WEREWOLF_MAIL_FROM` to a sender on your verified Resend domain, and `WEREWOLF_GAME_URL` to the public HTTPS address of the game. Players enable and verify their address in **Your post → Email alerts**. With mail configured, only verified subscribers receive alerts. Each alert links to the game and keeps letter text in the player's post. [Resend sending documentation](https://resend.com/docs/api-reference/emails/send-email)

**Showroom.** Open `/?showroom` (or `/?showroom&theme=seaside`, `&floor=terrazzo`, `&wall=fern-paper`) to see every catalogue item laid out in one room, with no server or account needed. It's the quickest way to check a new model.

**Palette.** The game and showroom draw in Lamplight & Plum. See [the palette notes](docs/plan-palette.md) for how plum, lamplight gold and paper are used.

**Region map.** Open `/?settle` to see the settlement picker's 3D map with no server (`/?settle=1` to `3` start it turned, for checking each side). Open `/?showroom&house=gwern` (any settlement id, or `flat`, `terrace`, `cottage`, `farmhouse`) to see a furnished home, with `&turn=1` to `3` for the other sides.

**Debug menu.** On the dev server, or with `?debug` in the address (remembered until `?debug=off`), a Debug button sits at the top of the game and the house previews; the `` ` `` key opens it too, and `?debug=menu` opens it straight away. It links to a preview of every house in every settlement, the starter studio, the region map and the showroom (`client/src/ui/debugMenu.ts`).

**Edit a location.** Sign in as Acre and open **Debug → Edit a location**. Search for a shared space, street, shop or upstairs room and select it to open its furniture and materials. **Save to project** publishes the draft and writes its layout under `server/data/location-layouts/` in the running server's project checkout. Keep that JSON file with the project to carry the design to other servers. **Discard** returns to the published layout.

## Playing

- **Walk** by clicking or tapping a tile. Click a chair, stool, bench or bed to sit on it. Drag to pan, scroll or pinch to zoom, and press **Q**/**E** (or use the side buttons) to turn the view in 90° steps. A wall that would block the view drops down to a stub.
- **Chat** with Enter. Messages appear as bubbles and in the chat log. The hand, note and chair buttons wave, dance and sit.
- **Decorate** (your own flat only): pick something from the drawer, and the ghost turns green where it fits and red where it doesn't. Click to place it. Click placed items to **Move**, **Turn** (R) or **Store** them (Delete). Small things (lamps, vases, plants) can stand on tables, and the floor and wall tabs swap materials. **Ctrl+Z** undoes the last change, including stores and material swaps.
- **Choose where to live** when you first sign in: the Commons has one city (Port Schelling), two towns and five villages and farms, shown on a 3D map you can turn and zoom. Each place has a resident cap, which the server checks when you move in, so a full place can't take anyone else (`shared/settlements.ts`). Your home becomes that place's kind of house: a city flat, a terraced town house with a kitchen, a village cottage with a bedroom, or a farmhouse with a long kitchen table, in the settlement's own materials (`shared/houses.ts`). Moving packs everything into your inventory and lays the new house out with its default furniture, which is free the first time you live in that kind of house.
- **Outside** takes you to **the Court**, the shared garden in the middle of the block. It has benches, a bandstand, a parasol table and a pond. Nobody can decorate it.
- **The Lantern House** (in Stoa-on-Sea on the Map) is a shared indoor house with four rooms off one front door: a front hall, a café, a library and a music room, joined by doorways. Interior walls drop to a stub whenever they'd hide someone, so you can always see everyone, from any of the four views.
- **Weather** is the same for the whole block and changes every 20 minutes or so: clear, cloudy, breezy, drizzle, rain, storms, fog, and snow in winter. Outdoors you see it and hear it. Rain wets the ground and leaves puddles, snow settles, and the bandstand, the parasol, the trees and the eaves keep you dry. In a flat you hear it muffled, and the chip by the room name says what it's doing outside. The speaker button sets the volume for sound effects and ambience separately, and how much weather to draw (Full, Light or Off).
- **Map** (in the dock) is how you get about: the map of the Commons, with each place's shared spaces and the homes of the people who live there, who's in, and who's a friend. Its **Move house** tab moves you to another settlement (everything in your home goes back to your inventory, and the server checks there's room). **Friends** handles requests and has a "Join" button for friends who are out and about.
- **Guestbook** is a pinboard per flat. Visitors pin notes and the owner can remove any of them.
- **Play** has the trivia quizzes and two minigames: *Tide Pool Pairs*, a 90-second memory game, and *Wind Chimes*, where you play back a tune of chimes that grows by a note each round. Play back a 9-note tune to win the Chime Mobile. Its **About you** tab has fifteen personality quizzes (below).
- **Catalogue** shows where to shop and your progress towards each set's bonus item. Visit the shop and use its counter or the room's **Shop** button to buy.

| Decorating: the ghost shows green where an item fits | The catalogue, with set progress |
| --- | --- |
| ![Decorate mode](docs/screenshot-decorate.png) | ![Catalogue](docs/screenshot-catalogue.png) |

### Safety

- Chat, notes, room names and usernames pass through a word filter that copes with common letter swaps (`sh1t`, `f.u.c.k`) without catching innocent words like *Scunthorpe* or *cocktail* (`shared/filter.ts`).
- Click any avatar or name for **Mute** (local to you), **Block** (server-side: you stop seeing each other's chat and notes, and they can't visit), **Report**, and, if it's your flat, **Ask to leave** (a kick with a 10-minute re-entry ban). Chat lines and notes have their own report flag.
- Flats can be **Open**, **Friends only** or **Locked** (cog next to the room name).
- Rate limits cover chat, guestbook posts, movement, edits, friend requests and reports, plus a cap on all traffic per connection (`server/ratelimit.ts`).
- Reports are stored in the `reports` table and logged to the server console. There's no moderator UI yet.

## How it fits together

```
shared/     data model, catalogue, placement rules, pathfinding, word filter, protocol, weather
server/     Node HTTP + WebSocket server, SQLite store, game logic, quizzes & minigame
client/     Vite + TypeScript + Three.js
  src/render/   world (scene, camera, room), weather, models, avatars, textures, thumbnails
  src/ambience.ts  synthesised rain, wind, birds and thunder
  src/ui/       HUD, panels, avatar editor, login, DOM helpers
  src/games/    quiz runner, memory game
  src/state.ts  client game state (plain data + events)
  src/controller.ts  pointer input → walking, sitting, editing, undo
tests/      rules and economy tests
```

**Rendering is separate from state.** `state.ts` holds plain data and emits events. `render/world.ts` subscribes and draws, and never changes state. `controller.ts` turns input into requests to the server. Nothing in the scene graph is saved. Rooms persist only as layouts.

**The server is authoritative.** The client uses the shared rules for its green/red preview, but every placement, move, purchase and reward is checked again on the server with the same code (`shared/placement.ts`). Quiz answers live only on the server (`server/data/quizzes.ts`) and are checked one question at a time. The memory game's cards are dealt on the server and revealed one flip at a time, so there is no layout to peek at, and scores come from the server's own count of moves. Repeating an activity within 30 minutes pays less (full, then half, then a quarter) to discourage farming.

**Realtime.** One WebSocket per player. Requests are `{ id, op, p }` and get one `res` back. The server also pushes events (`presence.join`, `avatar.move`, `chat`, `room.layout`, and so on). See `shared/protocol.ts` for the full typed list. Movement is path-based: the server runs A* (8-way, no corner cutting, seats allowed only as destinations), broadcasts the path and its start time, and every client animates along it at the same speed. The server can always work out where anyone is from that path and the clock.

**Performance.** Geometry and materials are cached and shared between items. There's one shadow-casting light, ambient occlusion is faked with soft contact blobs and floor-edge gradients (no SSAO pass), and furniture is only rebuilt when its own record changes.

## Data model

All of this is plain JSON. See `shared/types.ts`.

```ts
RoomRecord {
  id, kind: 'apartment' | 'public', ownerId, ownerName, name,
  shape: 'apartment',                 // key into SHAPES
  access: 'open' | 'friends' | 'locked',
  layout: {
    floor: 'oak-planks',              // material ids
    wall: 'buttermilk-plaster',
    items:     [{ uid, def, x, z, rot, parent? }],   // floor grid; parent = stacked on
    wallItems: [{ uid, def, wall, u, v }],           // wall grid: slot along, row up
  }
}

RoomShape {
  width, depth, mask?: string[],      // '#' = floor; lets you make L-shapes, alcoves
  walls: [{ id, x, z, axis, length }],// any number of wall segments
  wallRows,                           // wall grid height (rows of 0.5 units)
  door: { wall, u, x, z }, capacity
}
```

- `x, z` is the footprint's minimum corner after rotation. `rot` is 0–3, a quarter turn each.
- `parent` points at a surface item, and only one level of stacking is allowed. When a surface moves or turns, its children come with it (`relocateChildren`).
- Rugs (`rug: true`) only collide with other rugs, so furniture can stand on them and avatars can walk over them.
- Nothing may cover the door tile, and wall items can't cover the door opening.

The SQLite store (`server/store.ts`) has `users` (with a JSON `data` column for avatar, pebbles, inventory, materials, collection and set bonuses), `sessions`, `rooms` (JSON record), `guestbook`, `friends`, `friend_requests`, `blocks` and `reports`.

**Extra rooms and shared spaces.** Rooms are looked up by id rather than by owner, `kind` already allows `'public'`, and shapes are data. A `cafe` shape with an L-shaped mask is defined in `shared/rooms.ts` as an example. Placement, pathfinding and the renderer already accept masks and arbitrary wall segments. To open a café you'd save a `RoomRecord` with `kind: 'public'`, `ownerId: null` and `shape: 'cafe'`, and list it in the directory. Editing rights for public rooms (staff, say) would be a new check in `Game.ownRoom`.

## Adding furniture

Add the item to its theme file in `shared/furniture/`. Import the shapes and palette it uses from `./parts`. For example, a shelf-sized teapot fits in `cabin.ts`.

The Keepsakes tab lists quiz and minigame furniture prizes alongside their original theme listings. For an earned piece that belongs only on this shelf, use `theme: 'keepsakes'` and supply its reward source. Shelf membership is independent of set completion. Keep item IDs stable because rooms and inventories store them.

```ts
{
  id: 'teapot', name: 'Spotty Teapot', theme: 'cabin', kind: 'floor',
  size: [1, 1], height: 0.35, small: true,      // small = can stand on tables
  price: 25,                                    // or null + source for earn-only items
  desc: 'Always just boiled.',
  parts: [
    S([0.3, 0.26, 0.3], [0, 0, 0], PAL.cream, { t: 'fabric' }),       // body
    C([0.04, 0.16, 0.04], [0.16, 0.08, 0], PAL.cream, { rot: [0, 0, -50] }), // spout
    T([0.16, 0.035, 0.16], [-0.15, 0.1, 0], PAL.cream, { rot: [90, 0, 0] }),  // handle
    S([0.08, 0.06, 0.08], [0, 0.25, 0], PAL.coral),                   // lid knob
  ],
},
```

- Units are tiles. `at` is `[x, bottom y, z]` relative to the footprint centre on the floor, and the item's **front faces +z**. For wall items it's `[along the wall, up from the slot, out from the wall]`.
- The shapes are `B` (rounded box), `C` (rounded cylinder; `taper` narrows the top), `S` (sphere), `K` (cone) and `T` (torus, lying flat until you rotate it). Options are `r` (bevel), `rot` (degrees, applied roll, then tilt, then yaw), `seg` and `t` (texture).
- The textures are `wood`, `fabric`, `weave`, `knit` and `leaf` (tinted by the colour), plus `stripe`, `band`, `plaid`, `terrazzo`, `paper` and `squiggle` (two-tone, using `c` and `c2`) and `glow` (emissive).
- Optional flags: `surface: h` (small things can stand on it at height `h`), `seat: h` (avatars can sit), `rug: true`, `light: true` (adds a soft halo).
- Earn-only items need `price: null` and a `source` (`quiz`, `minigame` or `set`) so the catalogue can say where they come from.
- If it belongs in a set, add its id to that theme's `items` in `THEMES`. Then open `/?showroom&theme=…` and run `npm test`. The tests check that small items are 1×1, that earn-only items say where they're earned, and so on.

**Room materials** live alongside their furniture in `shared/furniture/`. Choose a surface pattern and supply its palette from `MATERIAL_PALETTE_SIZE`. For a new pattern, add its palette size and a matching drawing case in `materialCanvas`.

**Finishes** live in `shared/finishes.ts`. A finish names its compatible part roles, colours, texture, sheen, and earning condition. Tag the relevant model parts with `role` so one piece can retain its wood legs or brass fittings when fabric gets a new finish. Fabric-compatible finishes also appear in Your look.

## Adding a quiz

Append to `QUIZZES` in `server/data/quizzes.ts`:

```ts
{
  id: 'space', title: 'Night Sky', theme: 'studio', draw: 6,     // questions per run, drawn at random
  blurb: 'Stars, planets and things that go round.',
  questionCount: 6, rewardItem: 'globe-lamp',                    // or rewardMaterial, or neither
  bands: bands(60),                                              // pebbles for 100%, 75%, 50%, 0%
  questions: [
    { q: 'Which planet is known as the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], answer: 1 },
    // …more than `draw`, so runs vary
  ],
},
```

The answer order is shuffled on every run. A perfect score grants `rewardItem` (or `rewardMaterial`) the first time, and 15 bonus pebbles after that. If the reward is earn-only, set the item's `source` to `{ type: 'quiz', id: 'space', label: 'Perfect score in Night Sky' }`.

## Personality quizzes

The **About you** tab has fifteen quizzes with no right answers. Each result appears on your player card for visitors to see, and you can hide them all with one switch on your own card. Each quiz pays 30 pebbles the first time and a token 5 (diminishing) on retakes, so there's a reason to try them all without a reason to grind.

| Quiz | Sorts you into | Built on |
| --- | --- | --- |
| Four Letters | 16 four-letter types (E/I, S/N, T/F, J/P) | Jung's *Psychological Types* (1921) |
| Nine Points | 9 types | The enneagram's nine types |
| The Big Five | Openness, Conscientiousness, Extraversion, Agreeableness, Sensitivity (with bars) | Five-Factor Model |
| Four Humours | Sanguine, choleric, melancholic, phlegmatic | Classical temperaments |
| Four Styles | Direct, Inspiring, Steady, Careful | Marston's four behavioural styles (1928) |
| Work Compass | Six interest types | Holland's RIASEC |
| Conflict Style | Five ways of handling disagreement | Blake & Mouton's conflict grid |
| Lark or Owl | Lark, hummingbird, owl | Chronotype research |
| Social Battery | Introvert, ambivert, extrovert | Introversion–extraversion |
| Star Sign | 12 sun signs, from month and day | Western zodiac |
| Your Element | Earth, water, air, fire | Classical elements |
| Which Set Are You? | The four Pebble Court themes | Original |
| Which Houseplant? | Fern, cactus, monstera, ivy | Original |
| What Kind of Guest? | Five sorts of visitor | Original |
| Which Season? | Spring, summer, autumn, winter | Original |

**On names and rights.** All questions and result names are written for this game. Where a quiz follows a known framework it uses the public idea and credits that, not a branded test: *Myers-Briggs*, *MBTI*, *DiSC*, *16Personalities*, *Keirsey* and *The 5 Love Languages* are trademarks with copyrighted questionnaires, so none of their names, type nicknames or items appear. (Love languages and the animal chronotypes were left out because they're too close to someone else's product.) This is a sensible line rather than legal advice.

**Privacy.** Only the outcome key is stored (`traits` in the user's data). Answers aren't kept, and Star Sign never stores the birthday, only the sign. The server does the scoring (`submitPersona` in `server/activities.ts`), so results and rewards can't be invented on the client.

**Quiz results by player.** The server creates a `quiz_results` view in its SQLite database (`DB_FILE`, default `data/pebble-court.db`). It shows the latest saved outcome for each personality quiz and the latest completed score for each trivia quiz. Existing personality results appear as soon as the server opens the database. A legacy result can have a blank completion time. Trivia scores appear after the next completion. This is a database-side report. The player-card visibility setting still controls what other players see in the game.

```sql
SELECT username, kind, quiz_id, outcome, score, question_count,
       datetime(completed_at / 1000.0, 'unixepoch') AS completed_at_utc
FROM quiz_results
ORDER BY username, kind, quiz_id;
```

**Adding one.** Append to `PERSONA_QUIZZES` in `shared/personality.ts`. Use `pick(question, [text, outcomeKey], …)` for one-point choices, or `agree(statement, trait, reversed?)` for a four-point "that's me / not me" scale. Set `kind: 'top'` (highest score wins; ties go to the outcome picked most recently) or `kind: 'axes'` with letter pairs (keep an odd number of questions per axis so there are no ties), and `showBars: true` if the breakdown is interesting. `npm test` checks that every option points at a real outcome and that every outcome can actually be reached.

## Adding a theme

1. Add the id to `ThemeId` in `shared/types.ts`.
2. Add a `ThemeDef` to `THEMES` in `shared/catalogue.ts` with a name, colour, blurb, the set's `items` and a `bonus` item, which should have `price: null` and `source: { type: 'set', … }`.
3. Add the theme file to the furniture imports and list in `shared/catalogue.ts`. Define its furniture (and optionally materials and a quiz) with `theme: 'your-id'`.

The catalogue tab, set progress bar and bonus grant (`checkSets` in `server/economy.ts`) all pick it up from there.

## Adding a minigame

Follow `server/activities.ts` (Tide Pool Pairs). Keep the game's state on the server, have the client send moves rather than scores, and pay out through `grant()` with a `diminishing()` multiplier. Add the ops to `Requests` in `shared/protocol.ts` and their handlers to `Game.handlers`, put the client under `client/src/games/`, and add a card in `openPlay()` (`client/src/ui/panels.ts`).

## What's in this version, and what isn't

In: accounts, a starter flat and furniture, full decorating (grid snapping, rotation, collision, one level of stacking, wall items, floor and wall materials, undo), live presence, movement and chat for any number of players in a room, emotes and sitting, guestbooks, friends, a directory, access settings, the safety tools above, four trivia quizzes, fifteen personality quizzes, one minigame, a 41-item and 13-material catalogue across four themes with set bonuses, and phone support (tap to walk, pinch to zoom, touch-sized controls).

Not yet:

- Only one of the two or three planned minigames is built. A timing game is the natural next one, but timing needs a different anti-cheat approach (server-issued seeds with plausibility checks), since the server can't watch reaction times the way it can deal cards.
- No moderator dashboard for reports.
- No password reset. Sessions don't expire.
- The word list is deliberately short. Extend `BLOCKED` in `shared/filter.ts` for your community.
- The `?showroom` page and the `window.pebble` debug handle are left in on purpose. Neither can change anything on the server.
