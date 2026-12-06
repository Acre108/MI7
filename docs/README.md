# Plans

Pebble Court's design plans, what state each one is in, and the decisions still open. Update this page, and the date, when a plan's status changes.

Last updated 6 December 2026: the table-games plan is closed. Reversi, Go and Chess are built, and Dots and Boxes and Halma are dropped. Earlier, 5 December 2026: Chess is built at the Common Room table, with legal moves shown on tap, promotion, draw offers, automatic draws and a Chess Set for the first win by checkmate. Its rules are our own, checked against the standard perft counts. Earlier the same day: a debug button copies a link to whatever's on screen, for bug reports; tests now check by rule that doors fill their frames, a balcony's wall is flush with its facade and nothing hides a room's floor; and the Court's windows are dark by day. Earlier the same day: visual checks. `npm run visual` renders a fixed set of views, held still, and compares them with approved copies, so a look that changes by accident is caught before hand-over (AGENTS.md, "Visual checks"). Earlier the same day: a visual pass on the city's balconies. The balcony's wall is now drawn as the building's own brick, doors sit in lined frames, the scenery round the room casts shadows, and overcast days keep some sun. Earlier the same day: Port Schelling is on the block map. Its flats fill the blocks west of Pebble Court's, so it's one city, and its balconies get the same view as Pebble Court's (place-maps plan §10.7). Earlier the same day: decisions recorded. Reward garments keep fixed colours and keepsakes aren't traded. Townhouses and cottages get their own house designs. One rule across plans: a neighbour's space is made up until someone moves in, then it shows what they've set out. Wordcel vs Shape Rotator now counts both S/N and T/F. The blur and the low-poly pattern strength stay as they are, the country stays as built with nothing on the horizon, and the Werewolf defaults are confirmed. A full weather and seasons plan is to be written.

Earlier, 4 December 2026: Pebble Court's block is filled out. The Court fills its whole yard, every block has a roof terrace on its south wing, and from a street balcony the building across the street is cut away, so the street in front is clear (place-maps plan §11.3, stage 6).

Earlier on 4 December: milestone 3 of the place-maps plan is done. Pebble Court's block is one map, and every flat's balcony, the Court and the Roof Terrace are drawn from it: back flats look into their own yard, the Roof Terrace looks down into the Court as it's set out, and the whole block can be walked round at `/?showroom&map=pebble-court`.

Earlier on 4 December: milestone 2 of the place-maps plan is done. Willow Lane's shops now stand at the town's scale in the room as well as on the map, with their doors and windows unchanged, so the shops' interiors still match. Milestone 3 (Pebble Court's block) was planned, and its first two stages built: one map of the block in two rows either side of the tram street, and every starter street flat's balcony drawn from it.

2 December 2026: Dunbar has country round it: fields, hedgerows, tracks, a stream and a road out (the place-maps plan, §9.5). Willow Lane's scale is decided (the shops grow). The review fixes to the map are in: the main street meets the lane, the neighbours' hedges and terraces line up with your own, and old gardens are tested as they take their plot's shape. The low-poly release check now covers the map, and the table-games plan records Go being built before Chess.

| Plan | Status | Still to do |
| --- | --- | --- |
| [Catalogue and shops across the region](plan-catalogue-shops.md) | Implemented | Check the new streets and catalogue-to-shop flow from all four views, with mouse, touch and keyboard. |
| [Kudos and the work stand](plan-kudos.md) | Implemented | Playtest the weekly allowance, gift limit and first earned reward. |
| [Pixel Paint](plan-pixel-art.md) | Implemented | Playtest the time to display a framed picture or a repeating rug tile on mouse and touch. |
| [Games at the Common Room table](plan-table-games.md) | Closed. Reversi, Go and Chess built: set out on any tagged table, saved across restarts, with a two-minute reconnect grace and a keepsake for the first win. Dots and Boxes and Halma dropped | Nothing to build. Worth a two-person Chess playtest and a four-view look at a live game on the table. |
| [Werewolf](plan-werewolf.md) | Classic and four Phalla setups at both speeds, plus a slow beginner setup. Public rules, vote history, dusk recaps, postgame replay and [15 role interaction keepsakes](plan-werewolf.md#one-off-keepsakes-for-role-interactions) are implemented. | Human playtests and a configured mail delivery check. |
| [The Lamplight & Plum palette](plan-palette.md) | Built. It's the only palette; the pastel switch is gone | Nothing |
| [Content expansion](plan-content-expansion.md) | Done and reviewed. A real pre-expansion save is now a test fixture | Nothing |
| [Weather and outdoor areas](plan-weather.md) | Built in full, with the Roof Terrace and balconies | Write a full weather and seasons plan, including how far weather goes in gameplay. |
| [Personality quiz rewards](plan-quiz-rewards.md) | Built for all 17 quizzes: 179 reward items plus the four seasonal umbrellas. Rule settled: pebbles on the first take, the keepsake follows the latest result (checked again at every sign-in), retakes are weekly | The visual review: turn the furniture and outfits through all four views at normal play zoom. |
| [Quiz quality and rewards](plan-quizzes.md) | Quality pass done: 10 personality quizzes rewritten or tidied, 4 trivia quizzes rewritten, answers shuffled, every result rewarded. Whose Rules? added and rated 🟠. Ratings in sections 2–3, style guide for agents in section 4 | Playtest the rewrites. Tidy Whose Rules? (step 10). |
| [Backdrops](plan-backdrops.md) | Built in full: every balcony looks out on its place's street, out of focus, from its home's own address. Moving house gives a fresh balcony. The shared outdoor places are done through the plan below | Nothing: lived-in neighbours' balconies and gardens show as set out in Pebble Court's block and every place drawn from a row. Dunbar's map is left, under the place-maps plan. |
| [Homes, corridors and gardens](plan-homes.md) | Built: flats either side of a shared corridor with a lift, houses with a garden or yard and stairs up, and a Common Room in every place. A house's balcony (off its upstairs, on the first floor) and its garden are the front and back of the same two-storey house | Nothing. New players start in a city flat; flats are on floors 1–4 |
| [Backdrops for the shared outdoor places](plan-outdoor-backdrops.md) | Closed. All three built: the Court in its block with the neighbours' real balconies round it, the Roof Terrace on the quay over the harbour, and Willow Lane. Back flats in the Court's wings now look down into the real Court, people and all | Nothing |
| [A map of every place](plan-place-maps.md) | Milestone 1 built: Dunbar is mapped as a town, with Willow Lane at its heart, shops along the main street and on the odd corner, a church, a town hall and a school, and cottages, terraced houses and townhouses. Every balcony and garden is a spot on it. Walk round it at `/?showroom&map=fernhollow`. Milestone 2 built: the town is drawn round Willow Lane, its main street meets the lane, and the lane's shops stand at the town's scale in the room too. Milestone 3 built: Pebble Court's block is one map, two rows of blocks either side of the tram street, and every balcony, the Court and the Roof Terrace are spots on it. Walk round it at `/?showroom&map=pebble-court`. The country round the town is built: paddocks, allotments, a recreation ground, meadows, pasture, arable fields that change with the seasons, orchards and copses, hedged, with tracks, footpaths, a road out and a stream | Port Schelling is done (5 December): its flats fill the blocks west of Pebble Court's, one city; needs your four-view check. Homes to match the map: bigger townhouses and smaller cottages, two new house designs. Real neighbours' terraces and gardens on Dunbar's map once someone lives there (the block and the row places are done). The rest of milestone 4: the country taking each place's style, then Stoa-on-Sea, the villages and the farms. On Pebble Court's block: the café on the quay. The civic buildings. In the country: a tractor, and each place's weights from its row. |
| [Low-poly style](plan-low-poly-style.md) | Nearly all built: furniture, pets, garments, the avatar body and hair, every floor and wall material, every kind of outdoor ground, and lamp light. Classic stays the default | Review the rest of the catalogue from all four views. Convert the stepping stones, hedge and brick façade. The release performance check on a real device, now including a Dunbar balcony and garden with the map behind them. Look again at the hairline, the checker floor and the disc rule. |

## Decisions waiting on you

**Low-poly style**
- ~~How strong should the surface patterns be?~~ Decided (5 December): no strong view, so it stays at 1.
- When should the style become the default? Decide after the release check.

**Quiz rewards**
- ~~**Clothing colours**~~ Decided (5 December): fixed signature colours.
- ~~**Trading or gifting**~~ Decided (5 December): not planned.

**Quizzes**
- ~~**Wordcel vs Shape Rotator**~~ Decided and built (5 December): Four Letters splits its vote between S/N and T/F, and Work Compass breaks a tie.

**Weather**
- ~~Real seasons, or a faster game calendar?~~ Decided: real seasons, for the server's hemisphere, now visible in trees, grass and drifting petals and leaves (see the weather plan's open questions).
- Should weather ever matter to gameplay? Snowmen are the first step. Decided (5 December): write a full weather and seasons plan to settle how far it goes, such as skating on frozen ponds.

**Backdrops**
- ~~Which storey are balconies on?~~ Decided: the second floor. Every resident gets their own address on the street, and moving house gives a fresh balcony.
- When someone moves, should their balcony pieces go back to the inventory, or move with them? Built as planned: they go back, matching the home.
- ~~Should the neighbours' balconies show real neighbours' decorations?~~ Decided (5 December): yes, once someone lives there (see "Ideas that span plans").
- ~~Is the blur right?~~ Decided (5 December): yes.
- ~~Should a back flat's balcony in Pebble Court's block look down into the real Court?~~ Decided and built: yes, with its layout and its people (see the outdoor backdrops plan, open question 5).

**Place maps**
- ~~**Homes to match the map**~~ Decided (5 December): yes. Two more house designs, a bigger townhouse and a smaller cottage.
- ~~**Real neighbours everywhere**~~ Decided (5 December): yes, once someone moves in (see "Ideas that span plans").
- ~~**What a starter street flat sees**~~ Decided (4 December): two rows of blocks either side of the tram street, taking turns from the Court, so flats face each other across it; only the quay row's south wings (and the Roof Terrace) look over the harbour (the plan's §11.2 and §11.5).
- ~~**Willow Lane's scale**~~ Decided (2 December): the shops grow. The street's buildings will be drawn at the map's scale in the room too, with their doors, frontages and interiors, so the houses stay the measure for everything else (see the plan, §8.4).
- **The country round the town** (the plan's §9.5):
  - ~~**The horizon**~~ Decided (5 December): nothing on it. No camera angle reaches the horizon.
  - ~~**The roads out**~~ Decided (5 December): scenery.
  - ~~**How far**~~ Decided (5 December): the ring stays at about 110 past the town. Nothing is built beyond it.

**Homes**
- ~~Corridors, visits, house balconies, the social space, room height, name plates~~ Decided and built (see the plan's open questions).
- ~~The starter studio~~ Retired: everyone starts in a city flat in Pebble Court's block. Flats are on every floor.
- ~~Shared streets outside houses~~ Tried and dropped (30 November): three doors out of one house led to three different-looking streets. A house's front door opens the "where to?" panel, as before; its balcony and garden now show the same building from the front and back.

**Werewolf**
- ~~**Name and theme, revealing roles on leaving, the dead reading the wolves' chat**~~ Confirmed as built (5 December).
- **Email when a Werewolf letter arrives:** players can verify an address and opt in under **Your post → Email alerts** when a sender is configured.

## Ideas that span plans

- **Made up until someone moves in (decided 5 December).** Every player space seen from another room is made up until someone lives there, then it's real. This covers neighbours' balconies, terraces and gardens, in every place. An empty address gets seeded dressing. Once a resident has it, it shows what they've set out. Built on 5 December for Pebble Court's block (every balcony, street and back) and for every place drawn from a row (balconies and gardens either side). Still to do: Dunbar's map (terraces and gardens).
- **A full weather and seasons plan (to write).** It should decide how far weather and the seasons go in gameplay beyond snowmen, such as skating on frozen ponds.
- **Day and night.** Built in `4ee1a92` (`shared/daytime.ts`, `client/src/render/daylight.ts`). The low-poly lighting follow-ups should be checked in the evening light as well.
- **Visual check baselines (to tidy).** The approved pictures for `npm run visual` live only on this machine, ignored by git (5 December). Eventually decide where they belong, or clean them up.
- **Wardrobe attachment points.** Hats, neckwear and umbrellas (the left hand) use them. Some planned reward clothing needs more, such as feet.

## Built without a plan

Willow Lane and the Lantern House (`1365d54`) went in without a plan document. Their rules are recorded in [AGENTS.md](../AGENTS.md), which covers building locations to be seen from all four sides.
