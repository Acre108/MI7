# Plan: weather and outdoor areas

**Status:** built in full. Milestones 1–5 are done, including the umbrella and rain-soaked avatars (3d) and all of section 5. The window item came with the Cabin Window and Porthole views (`4ee1a92`). The Roof Terrace, balconies and the Balcony Parasol Table (1b) followed.

Where the build differs from the plan, the text below has been updated.
**Scope:** one shared outdoor area (the Court itself), a block-wide weather system with eight conditions, synthesised weather sounds, and muffled weather inside flats.

Today every room is an indoor diorama, so weather needs somewhere to happen first. The game is called Pebble Court, but there is no court yet. This plan builds one: a courtyard garden inside the block where everyone can meet, with the building's walls on two sides and the sky overhead.

---

## 1. Outdoor areas

### 1a. The Court

The first outdoor room is a public garden courtyard. It reuses the existing `public` room kind, which nothing uses yet.

- **Shape.** Add `court` to `SHAPES` in `shared/rooms.ts`: roughly 16 × 14 tiles, with a floor mask that leaves a corner open for a pond and cuts out the corners for planting beds. The north and west walls stay. They're the building's outer facade, with painted windows and the lobby door in place of the flat's door. The south and east edges are open and end in a low hedge that is part of the diorama base. They are not walls, so nothing needs cutting away when the camera turns.
- **New shape fields.** `RoomShape` gains `outdoor?: boolean`, which turns on weather, the sky backdrop and outdoor audio, and `ground?: string[]`, one string per row (`g` grass, `c` cobbles, `s` gravel, `w` water, `b` planting bed) so one room can mix surfaces. The existing `mask` still decides what is walkable. Water and beds are left out of it, so they're rendered but never walked on, and `isFloorTile` didn't need changing. Indoor shapes leave both fields unset and behave exactly as they do now.
- **Fixed layout.** The Court's `RoomRecord` has `ownerId: null` and a layout seeded on first start: benches, a lamp post, planters, the lemon tree, and a new *parasol table* and *bandstand* (see 1c). Nobody can decorate it. The existing `edit.*` handlers already refuse non-owners.
- **Getting there.** The Court is pinned to the top of **Visit** and gets its own button in the HUD ("Go outside"). Leaving it returns you to your own flat. Capacity is 30, matching the café example.

### 1b. Other outdoor spaces

Built: a shared rooftop terrace and a private balcony for every home. Both use the same `outdoor` flag as the Court, plus three new shape fields:
- `edge: 'railing'` draws a waist-high railing instead of the hedge, on every open edge. That includes the west edge when there's no west wall.
- `wind` is a multiplier on the Court's wind. `windAloft` in `shared/weather.ts` applies it to sway, slanting rain, blown leaves and the wind's sound.
- `decorThemes` limits which shelves can be placed. `allowedHere` in `shared/placement.ts` enforces it for floor and wall items, on the client and the server.

**The Roof Terrace** (`shared/rooftop.ts`, 14 × 12, seeded from `PUBLIC_LAYOUTS`):
- **Layout.** It's open on three sides behind the railing. The north side is the stair tower's wall, with the door, so the rooftop keeps the north/west wall rule.
- **Weather.** It's 1.6 times as windy as the Court.
- **Ground.** Decking, gravel, a small lawn and planting beds. Decking is the new `d` ground letter, which also gets puddles.
- **Furniture.** New fixtures stand along the tower: a water tank and chimney stacks, which fade as they report their real heights. There are also festoon light posts and a brass telescope (`shared/furniture/rooftop.ts`), a café table, deckchairs, benches and plants.
- **Getting there.** The Court's room card has an "Up to the roof" button, and the rooftop has "Down to the Court". It is also listed in Visit like the other shared spaces.

**Balconies** (`shared/balcony.ts`, 6 × 4):
- **Shape.** The home's outside wall is on the north side, with a french door. Decking runs out to a railing on the other three sides, and it's a little windier than the Court (1.25).
- **The room.** Every home has one, with the id `<homeId>~balcony`. The server creates it the first time anyone steps out (`newBalcony`) as a room of kind `balcony`, owned with the home. A home's room card has a "Balcony" button, and the balcony has "Back inside".
- **Visitors.** They follow the home's rules (`gateRecord`): a locked or friends-only home locks its balcony the same way. Being asked to leave either room keeps someone out of both. Balconies aren't listed in Visit and have no settings of their own.
- **Decorating.** The owner can place only garden and weather pieces. The Decorate drawer filters to those and hides the floor, wall and pet tabs, because the ground comes with the place. The server refuses floor and wallpaper changes outdoors. A new balcony is bare, and lost keepsake finishes come off balcony pieces as well as home pieces.

**Balcony Parasol Table:** a Weather shop piece (spring and summer) with a canopy that keeps the rain off the tiles around it.

**Rain fixes found on the small balcony:**
- Rain and snow now start lower over small rooms (`topFor`).
- The cloud shade covers only the diorama.
- Raindrops parked under cover no longer draw stray streaks below the base. This was an older bug that the Court's large base mostly hid.

*Checks:* `tests/rooms.test.ts` seeds and checks the rooftop like every shared space: everything fits, every tile is reachable, and the shape rules hold. It also covers:
- the railing, the open west side and the extra wind
- a balcony refusing every piece from other shelves, and fitting every piece from its own
- the server creating a balcony on first visit, owner-only decorating, and visitors following the home's access
- balconies left out of Visit, and floors and settings refused outdoors

`tests/weather.test.ts` covers `windAloft`. A headless Chrome check turned `/?showroom&house=rooftop` and `/?showroom&house=balcony&weather=rain` through all four views.

### 1c. Shelter

Rain and snow don't fall on covered tiles. A tile is covered if it's beneath a canopy item or within one tile of the facade walls (the eaves).

- Add `canopy?: [number, number]` to `FurnitureDef`: the footprint it shelters, which can be bigger than the footprint it blocks. A parasol table blocks 1 × 1 and covers 3 × 3. The bandstand covers its whole area.
- `coveredTiles(shape, layout)` lives in `shared/placement.ts` next to `blockedTiles`, so the client and tests agree on it.
- Shelter is visual and social. No rain particles fall there, the ground underneath stays dry and free of snow, and drops sound hollower overhead. (The renderer passes a one-texel-per-tile cover map to the outdoor shader. Only surfaces below about 1.2 units count as sheltered, so a parasol's own top still catches snow.) There is no gameplay penalty for standing in the rain. This is a cosy game.

---

## 2. The weather model

### 2a. One sky for the whole block

All outdoor rooms share one current weather, because they're the same building under the same sky. Flats hear it and see it dimly through the walls (section 4c). The server owns the weather, but the forecast is **deterministic from the clock**. It's a pure function in a new `shared/weather.ts`:

```ts
export type WeatherKind = 'clear' | 'cloudy' | 'breezy' | 'drizzle' | 'rain' | 'storm' | 'fog' | 'snow';
export interface WeatherState { kind: WeatherKind; intensity: number; since: number; until: number; rainbow?: boolean }
export function weatherAt(t: number, seed: string): WeatherState;
```

Being deterministic means nothing has to be saved or migrated. A restart picks up exactly where it left off, every server process agrees, and tests can check any moment. The seed is a server setting (`WEATHER_SEED`, default fixed) so a deployment can get its own sky.

### 2b. How it changes

- Time is split into **20-minute slots**. Each day's first slot is drawn from `hash(seed, day)`. Every later slot follows from the one before it through a small Markov table, so weather builds up and clears naturally (cloudy → drizzle → rain → storm → rain → cloudy) rather than jumping around. Working out a day is at most 72 table lookups.
- **Season** comes from the server's calendar month and reweights the table. Snow only appears from December to February, fog is commonest in autumn, and storms in summer. Northern-hemisphere seasons are the default. If players ask, a `WEATHER_HEMISPHERE` setting can flip them.
- **Intensity** (0–1) ramps over the first and last 90 seconds of a slot, so a downpour fades in and out and never switches on in one frame.
- **Clear is the most common condition** (about 40% of slots across a year), and fog and snow are uncommon enough to feel like events.
- **Rainbow.** A clear or cloudy slot straight after rain has a 50% chance of a rainbow for its first 6 minutes.

Starting proportions per season, before the transition table shapes them:

| | Clear | Cloudy | Breezy | Drizzle | Rain | Storm | Fog | Snow |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Spring | 35 | 20 | 15 | 15 | 10 | 2 | 3 | 0 |
| Summer | 50 | 15 | 15 | 5 | 7 | 6 | 2 | 0 |
| Autumn | 25 | 20 | 15 | 12 | 13 | 4 | 11 | 0 |
| Winter | 25 | 25 | 10 | 8 | 8 | 1 | 8 | 15 |

These are tuning values. Test them by simulating a year in a test (2c) and looking at the spread.

### 2c. Server and protocol

- `RoomSnapshot` gains `weather: WeatherState` for everyone, not only in outdoor rooms. Flats need it for muffled sound.
- A new event `{ t: 'weather'; weather: WeatherState }` goes to all connected clients when a slot changes. One server interval checks once a minute, and anyone who missed the event is corrected on their next snapshot.
- Lightning strikes are events too: `{ t: 'weather.strike'; at: number; distance: number }`. They go to every connected client, because thunder also reaches flats (4c). Only clients in an outdoor room show the flash, and everyone at the Court sees it at the same moment.
- One shared one-second tick (`Game.onTick`) runs over the live rooms. Weather uses it, and pets can hook into it later instead of adding a timer each. During a storm the server picks a strike every 15–50 seconds. `distance` (0.2–1) sets how long the thunder lags behind the flash and how loud it is.
- Tests in `tests/rules.test.ts`: the same timestamp and seed always give the same state; neighbouring slots only change along table edges; there's no snow outside winter; intensity stays between 0 and 1 and is continuous across slot boundaries; and a year of slots lands within ±3 points of the table above. The year test pools four seeds: weather comes in streaks, so a single sky's year can drift about 5 points from the table without the chain being biased.

---

## 3. Rendering

All of this lives in a new `client/src/render/weather.ts` with a `WeatherView` class. `World` creates it, calls `setWeather(state)`, `setOutdoor(shape)` and `strike(distance)`, and runs it from `frame()`. When a room isn't outdoor, the view hides its particles and only adjusts the light slightly.

### 3a. Sky and light

- **Backdrop.** The renderer is already transparent (`alpha: true`), so the sky is a CSS gradient on the world container. Each condition has a top and bottom colour, and they crossfade with intensity. Clear is soft blue to peach, storm is slate to dusky violet, fog is pale grey, snow is cool white. Indoor rooms keep today's background.
- **Light.** Each condition has a target for the hemisphere light's colour and intensity, the sun's intensity, and its shadow strength. Clouds and rain dim the sun and soften shadows, and fog nearly removes them. `WeatherView` eases toward the targets over a few seconds.
- **Cloud shadows.** On cloudy and breezy days, a large tileable noise texture drifts slowly across the ground as a multiply-blended plane just above the floor, so patches of shade roll through the Court. The same texture comes from `textures.ts`, drawn on a canvas, which keeps to the no-asset rule.
- **Fog.** `scene.fog` with a colour matching the sky, near and far set so the far corner of the Court softens but avatars stay readable.
- **Rainbow.** A wide, faint arc mesh behind the facade, fading in and out.

### 3b. Particles

- **Rain.** About 1,500 streaks (one `InstancedMesh` of thin quads, or `LineSegments` with a position buffer) fall inside a box over the room, slanted by wind. Drops that reach the ground respawn at the top. Drizzle uses a third as many, slower and shorter. Storm uses all of them with a stronger slant. Drops skip covered tiles: when a drop respawns, its x and z are checked against `coveredTiles` and re-picked if covered.
- **Splashes.** A small pool of tiny expanding rings on the ground and on furniture surfaces (using `surface` heights), recycled as drops land.
- **Snow.** About 600 soft round sprites drifting slowly with a sideways wobble. No splashes.
- **Breezy.** A few dozen blown leaves and petals, tumbling.
- **Wind sway.** Plants (`garden` theme items and the hedge) get a gentle vertex sway in breezy weather, rain and storms. Do it with `onBeforeCompile` on their materials so models stay as they are.
- **Performance.** Particle counts scale with a quality setting (Full / Light / Off) in the sound menu, which becomes a settings menu. Light is the default when `devicePixelRatio > 2` or the screen is narrow. Particles live only inside the room's bounding box, and the whole system builds no new geometry after it starts.

### 3c. Ground that remembers

- **Wetness** goes up from 0 to 1 over about two minutes of rain and dries over about five once it stops. Wet ground has lower roughness and is darker. Puddles fade in on cobble tiles as a decal from a canvas texture. Puddles never form on covered tiles.
- **Snow cover** builds over about four minutes of snow. A white blend in the ground material is driven by a uniform, and flat tops of benches, planters and the hedge get the same blend for any normal pointing up (`onBeforeCompile` again). It melts over about ten minutes.
- Wetness and snow cover live only on the client and derive from the weather timeline. A client that joins mid-storm calls `weatherAt` for the last few slots to work out how wet the Court should be, so arrivals see the same ground as everyone else.

### 3c+. Freezing and footprints (built)

**How cold it is.** `coldness` in `shared/weather.ts` gives a number from 0 to 1. Four things set it:
- **The season's chill** (`SEASON_CHILL`), blended across each change. Winter is cold, autumn and spring are mild, and summer is 0, so it never freezes.
- **Night**, which makes it colder, especially under a clear sky.
- **Snow**, which keeps it cold.
- **Rain and daytime sun**, which warm it up.

`stepGround` uses it to drive two new values in `GroundState`, frost and ice. Each forms and melts at the points in `FREEZE`, and melts only once it's properly milder than it formed. Rain thaws both twice as fast. `groundAt` replays two hours of weather and daylight, so someone arriving at dawn sees the same frozen pond as everyone else.

**What it looks like in practice:**
- **Frost** rimes everything on a clear winter night within a few minutes, and the morning sun burns it off.
- **Ponds** freeze over in about a game night of hard cold. A grey winter day holds the ice, and sun or rain thaws it.
- **Late autumn.** In late November, clear nights frost but the ponds don't freeze.
- **Frozen puddles** don't dry, and settled snow doesn't melt while it's freezing.

**Effects:**
- **Frost:** a speckled pale rime in the outdoor material (`uFrost`), mostly on upward faces and in the open, under any snow.
- **Frozen ponds:** pale and milky with faint cracks (`pond.ts`). Ripples and raindrop rings stop as the ice sets, and snow settles on solid ice. The ice is cosmetic: frozen water still isn't walkable.
- **Icy puddles:** they turn pale and glassy.
- **Breath clouds:** soft puffs from each avatar's mouth outdoors once `coldness` passes 0.55. Robots don't breathe.
- **Footprints:** left and right prints every 0.3 tiles walked in settled snow or a thick frost, out in the open. They start as a shadowed dent and fill back in over about 70 seconds, three times as fast while snow is falling, and vanish quickly in a thaw.

**Previewing.** Use `/?showroom&house=court&weather=clear&date=2026-01-15&time=07:00&frost=1&ice=1` for a frosty dawn with a frozen pond. Use `&weather=snow` and walk an avatar to see footprints and breath. `frost=` and `ice=` set the starting ground, which then follows the preview date and time.

The debug menu does the same live, in the game or a preview. Open it with the Debug button or the `` ` `` key. You can:
- pin the season, with chips or a date
- pin the weather
- pin how cold it is
- skip ahead with Frost now, Freeze ponds, Settle snow, Soak and Clear ground

Its readouts show what's on screen, including the season blend and the ground's wet, snow, frost and ice. Only that browser sees any of it (`client/src/render/weatherDebug.ts`).

*Checks:* tests in `tests/weather.test.ts` cover:
- summer never freezing
- clear nights being colder than cloudy ones, and nights colder than days
- frost by night and gone by mid-morning, with the ice still there
- a grey day holding the ice, and rain thawing it in half the time
- frozen puddles and lingering snow
- late-autumn frosts without ice
- the replayed ground freezing on some winter dawn, and never in July

### 3d. Avatars

- **Rain-soaked.** Avatars caught in the rain outdoors darken slightly and turn a little shinier in their hair and clothes. They soak through in about 40 seconds of full rain and dry in about a minute under cover, indoors or in snow. `stepSoak` in `shared/weather.ts` holds the rule. Each screen works it out from shared positions and weather, so nothing is sent over the network. An avatar only gets its own copies of its clothing materials the first time it gets wet.
- **Umbrella.** The outfit has an umbrella slot (`AvatarLook.umbrella`, defined in `shared/umbrellas.ts`).
  - **Default and None.** Leaving the slot unset means the free Everyday Brolly, whose canopy matches the wearer's top. Choosing "None" means carrying nothing and getting rained on.
  - **Unlocking more.** Other umbrellas unlock three ways, set by each one's `availability` in `shared/clothing.ts`:
    - A Which Season? result gives one umbrella per result. It is swapped when a retake changes the result, and a lost umbrella falls back to the Everyday Brolly.
    - The Weather tab sells umbrellas in their season, through `shop.buy` with kind `garment`.
    - Prizes: a perfect Baker's Dozen wins the Gingham Brolly, and playing back the full Wind Chimes tune wins the Chime Umbrella. Wind Chimes sets this with its `garmentRule`, and the label quotes that rule. Prizes are kept for good.
  - **Behaviour.** It opens whenever the avatar stands in the open in rain or snow (`umbrellaWeather`) and folds away under cover and indoors. It also folds for dancing, so dancing in the rain soaks you. Under an open umbrella an avatar only gets damp, at a quarter of a full soak.
  - **Rendering.** It hangs from an attachment point on the left hand, so waving with the right still works. Its shaft is held upright and leans in over the head, so the face stays visible from all four views. Speech bubbles rise above it. Picking an umbrella in Your look opens it in the preview for a few seconds.

### 3e. Lightning and accessibility

- A strike lifts the hemisphere light briefly and brightens the sky gradient for about 120 ms, sometimes with a second smaller flicker. Thunder follows `0.4 + distance × 3` seconds later (section 4).
- **Photosensitivity:** there are never more than two flashes within one second, a flash never goes to full white, and the brightness change stays under 20%. Under `prefers-reduced-motion`, or with the setting off, lightning flashes become a gentle darkening, particles drop to Light, and the cloud-shadow drift is slowed.

---

## 4. Sound

Everything stays synthesised in Web Audio, in keeping with the README: no audio files. Weather ambience goes in a new `client/src/ambience.ts` that shares the `AudioContext` from `audio.ts`. Export `ac()` and the master gain.

### 4a. Signal graph

```
 noise buffers (white, pink, brown; 4 s, looped, made once)
      │
      ├─ rain bed ── bandpass ~1.8 kHz ─┐
      ├─ drops ───── short clicks ──────┤
      ├─ wind ────── lowpass + LFO ─────┼─→ weather bus ─→ indoor filter ─→ ambience gain ─→ master
      ├─ thunder ─── lowpass, decay ────┤                 (lowpass, off
      └─ birds ───── FM chirps ─────────┘                  outdoors)
```

- **Rain bed.** Pink noise through a bandpass. Drizzle is quiet and higher (about 3 kHz). Rain sits at about 1.8 kHz with more gain, and storm adds a second, lower band (about 600 Hz) for a heavy roar. Gain follows `intensity`.
- **Drops.** Individual taps on top of the bed: very short noise bursts (5–15 ms) through a resonant bandpass at a random 2–5 kHz, at random intervals. Fewer, louder taps for drizzle and dense quiet ones for rain. Under a canopy the taps change to a hollower pitch (about 900 Hz) to sound like rain on fabric.
- **Wind.** Brown noise through a lowpass whose cutoff (200–900 Hz) and gain wander on a slow random LFO, plus an occasional gust: a 3–6 second swell. It's audible when breezy, under rain and storms, and as a soft, low hush in snow.
- **Thunder.** A brown-noise burst through a lowpass that falls from about 400 Hz to 60 Hz, with a 2–5 second decay and a few amplitude wobbles for the rumble. A near strike (small `distance`) adds a sharp opening crack, a short burst of white noise. Loudness falls with distance and is capped below the level of a UI chime.
- **Birds** (clear and cloudy, daytime-feeling): a sine whose frequency is swept by a second oscillator, in short phrases of 2–5 chirps at 2–4 kHz. One to three "birds" have different base pitches, with 4–12 seconds of silence between phrases. They stop as rain begins.
- **Fog** has no sound of its own. The world just gets quieter: birds are less frequent and the wind is gentler.
- **Snow** is near silence by design: a very low wind hush, and nothing else.

### 4b. Crossfades

Each layer has its own gain node. When the weather changes, layers fade to their new targets over the same 90 seconds the visuals use (`linearRampToValueAtTime`), so sound and picture change together. Entering or leaving a room fades over 0.6 seconds instead.

### 4c. Indoors

Flats still hear the weather, muffled, which makes them cosier. The **indoor filter** is a lowpass at about 500 Hz with gain down about 14 dB, plus a soft tick of drops on the door's window. Birds are dropped indoors. Thunder still reaches flats, quiet and low, and has no flash. Indoors there is no lightning flash and no particles. The only visual change is the sun dimming a little in cloudy or rainy weather.

### 4d. Volume and settings

- Split the current single mute into **Sound effects** and **Ambience**, each with on/off and a volume slider. Store both in `localStorage` as the mute is now (`pc.sound`, plus a new `pc.ambience`). An existing `pc.sound = 'off'` turns both off, so nobody who muted gets surprise rain.
- Ambience starts at 50% of the effects level.
- Browsers block audio until the first click or tap. Ambience starts on the first gesture, through the same `ac()` resume that sound effects already rely on, and fades in so it never pops.
- When the tab is hidden, ambience fades out and the noise sources are suspended. They resume when the tab is visible again.

---

## 5. Small touches (optional, after the core)

- **Weather chip** in the HUD next to the room name: an SVG icon and a word ("Drizzle"). Hovering shows "Clearing in about 10 min" using `until` and the next slot.
- **Emotes that respond:** waving in falling snow throws up a puff of flakes from the raised hand, and dancing in the rain splashes around the dancer's feet. Both happen only out in the open (`World.weatherOn`).
- **Weather catalogue items** on a new Weather shelf. Each piece is sold only in its own seasons (`FurnitureDef.seasons`), and owned pieces stay all year. The Rain Chain is a copper wall piece for spring and autumn, the Snow Globe is a table piece for winter, and the Sun Catcher is a wall piece of coloured glass for summer. The weather state carries the block's `season` in the server's hemisphere. The shop shows "Back in winter" out of season, and `buy` refuses with the same message. A parasol table for balconies waits on balconies. Glass without the glow texture now renders clear, so the snow globe's scene shows through.
- **Window wall item.** Built: the Cabin Window and Porthole show the live sky.

---

## 6. Files

| File | Change |
| --- | --- |
| `shared/types.ts` | `RoomShape.outdoor`, `RoomShape.ground`, `FurnitureDef.canopy` |
| `shared/rooms.ts` | `court` shape. `isFloorTile` treats water as void |
| `shared/weather.ts` | **new**: `WeatherKind`, `WeatherState`, `weatherAt`, season tables |
| `shared/placement.ts` | `coveredTiles` |
| `shared/protocol.ts` | `weather` on `RoomSnapshot`; `weather` and `weather.strike` events |
| `shared/catalogue.ts` | parasol table, bandstand, lamp post, planter, hedge parts; grass, cobble and gravel ground materials |
| `server/game.ts` | seed the Court room; weather interval; strikes for outdoor rooms; weather in snapshots |
| `server/index.ts` | `WEATHER_SEED` / `WEATHER_HEMISPHERE` settings |
| `client/src/render/weather.ts` | **new**: `WeatherView` (sky, light, particles, wetness, snow cover, lightning) |
| `client/src/render/world.ts` | build ground from `shape.ground`, open edges and hedge, host `WeatherView` |
| `client/src/render/textures.ts` | grass, cobble, gravel, cloud noise, puddle textures |
| `client/src/ambience.ts` | **new**: noise buffers, layers, indoor filter, crossfades |
| `client/src/audio.ts` | export the shared context; separate effects and ambience volume |
| `client/src/ui/hud.ts` | "Go outside" button, weather chip, settings menu |
| `client/src/ui/panels.ts` | the Court pinned to the top of Visit |
| `tests/rules.test.ts` | weather determinism, seasons, distribution, `coveredTiles`, Court shape walkable from the door |

---

## 7. Milestones

1. **The Court, no weather.** Shape, ground mask, fixed layout, Visit and HUD entry. *Acceptance:* two players walk from their flats to the Court, sit on a bench, chat, and walk around the pond without crossing it. Turning the camera never hides the open edges. Old flats look and behave the same.
2. **Weather model.** `shared/weather.ts`, snapshot field, events and tests. *Acceptance:* every client shows the same condition at the same moment, a server restart doesn't change it, and the simulated year matches the table.
3. **Visuals.** Sky, light, rain, snow, fog, cloud shadows, wetness, covered tiles, lightning. *Acceptance:* in a storm, two players see the same flash at the same time. No rain falls under the parasol. Someone arriving mid-rain sees puddles already there. Frame time on a mid-range laptop stays within 2 ms of a clear day at Full quality.
4. **Sound.** Ambience layers, crossfades, indoor muffling, settings. *Acceptance:* rain fades in alongside the visuals. Thunder lags the flash. Going indoors muffles everything within a second. A player who had muted sound before this change hears nothing. A hidden tab makes no sound.
5. **Small touches**, picked from section 5. *Acceptance:* the umbrella opens in rain and snow and folds under the parasol, and its holder's face stays visible from all four views. A dancer in the rain gets soaked and splashes. A wave in falling snow throws up flakes. Each weather piece sells only in its season, and the server refuses it out of season. *Checks:* `tests/weather.test.ts` covers umbrella weather, soaking, drying and the damp cap under an umbrella. `tests/rules.test.ts` covers seasonal selling and "Back in …" labels, and checks that every season has a piece. A headless Chrome check of `/?showroom&house=court&weather=rain` and `&weather=snow` turned the umbrella through all four views, soaked a dancer and caught a wave's puff. The `/?showroom&theme=weather` check looked at the three pieces.

---

## 8. Open questions

- **Real seasons or a game calendar?** Decided: real seasons. The block's season is the real one for the server's hemisphere (`WEATHER_HEMISPHERE`, north by default), on the meteorological dates: spring from 1 March, summer from 1 June, autumn from 1 September, winter from 1 December. Weather odds and seasonal shop pieces switch on the date itself.
  - **How it looks** (`shared/seasons.ts`). The look blends over a week either side of each change (`seasonMix`, `seasonLookAt`).
    - Outdoor trees marked `deciduous` (the Court's plane trees, also in Willow Lane) go fresh green in spring, deep green in summer, orange and gold in autumn, and bare brown-grey in winter.
    - Other outdoor foliage, such as hedges and potted plants, shifts only slightly. Outdoor grass and meadow fade and warm with the year. Indoor plants never change.
    - Blossom petals drift in spring and leaves fall in autumn, even on still days. The weather chip's tooltip names the season.
  - **Previewing.** `?date=YYYY-MM-DD` previews a day's look on one screen (`/?showroom&house=court&date=2026-10-20`). The weather and the shop still follow the real date.
  - **Southern players** still get the server's seasons. The world is shared, so it has one sky and one season.
  - **The region map follows too** (`client/src/render/regionMap.ts`). Its trees, fields and hedges turn with the season: the plane trees go gold and then bare, while pines, hedges and bushes stay evergreen. Snow, frost and wet ground show on everything facing up. The sun moves with the time of day and dims under cloud. Windows light up after dark, and the sky behind the map matches the Court's.
    - **How it's tagged.** Each baked vertex carries a `fol` tag (deciduous, evergreen, grass or window), and the map's material has its own uniforms (`MAP_U`).
    - **Where it gets the conditions.** In the game the map reads the live weather view, so the debug menu's overrides apply to it too. A new player's map uses the real season and time.
    - **Previewing.** Use `/?settle&date=2026-01-15&time=11:00&snow=1&frost=0.4`. `wet=` and `ice=` also work, and the debug menu's pinned weather shows on the preview too.
- **Day and night.** Not part of this plan, but the sky and light targets are written per condition so a time-of-day multiplier can be added later without redoing them.
- **Should weather ever matter?** The first weather-only activity is built: **snowmen** (`shared/snowman.ts`, and the `snowman.roll` and `snowman.dress` handlers in `server/game.ts`).
  - **Building.** Once the snow has settled (`SNOWMAN.snowToBuild`) in any outdoor room, anyone can start one beside them. Everyone there helps: six rolls of snow, from any mix of players, grow the base, the body, then the head. The builders are credited in the chat.
  - **Its body.** It stands on the avatar's own skeleton, as the body kind `snowman`, which players can't pick. So every garment fits it exactly as it fits an avatar. It has snow skin, coal eyes, a carrot nose, a coal smile and twig hands.
  - **Dressing.** Anyone can lend it a top, bottoms, hat, neckwear or umbrella they've unlocked, and the server checks ownership. Free tops and bottoms go on in the dresser's own colours. An umbrella someone lends it goes up in rain and snow.
  - **Its tile.** It blocks its tile for walking, and arrivals see it in the room snapshot. Nothing can be placed or moved onto it while it stands (`snowmanInTheWay`, checked by the server's `edit.place` and `edit.move`). The placement ghost turns red there too. Small pieces stacked on a surface aren't affected.
  - **Melting.** Once the settled snow thaws (`SNOWMAN.meltBelow`), it slumps and sinks over `SNOWMAN.meltSeconds`, then it's gone, and the room is told.
  - **Not saved.** A snowman is kept only by the running server, one per outdoor room.
  - **In the HUD.** The room card's snowman button reads "Build a snowman", then "Roll snow (n/6)", then "Dress the snowman", which opens a wardrobe of the player's own unlocked clothes.
  - **Tests.** `tests/snowman.test.ts` covers building only outdoors in settled snow, rolling together, credit, blocking, arrivals, dressing with ownership and colours, and melting away.
  - **Next (5 December 2026):** write a full weather and seasons plan that decides how far weather and the seasons go in gameplay, for example skating on frozen ponds. It's not written yet.
