# Preparing Pebble Court for content expansion

**Status:** Done and reviewed (27 November 2026). All seven sections are built, and each has a verification note below. Commits:

- `6b1528f`: catalogue and content checks (sections 1–2)
- `907b668`: wardrobe (section 3)
- `3bd0733`: finishes (section 4)
- `d4e4172`: quiz split and keepsakes (section 6)
- `1365d54`: pets (section 5)
- `fa0192d`: minigames (section 7)

**Review.** Sections 2–7 each record a verification run below, and section 2 includes the catalogue speed measurements. The review then checked what was still open:
- **Clean checkout.** A fresh checkout of `4ee1a92` type-checks, builds and passes its tests. `server/data/quizzes.ts` is now in git. Before the expansion it wasn't, and that code couldn't run without it.
- **Content checks.** No test hard-codes a content count. Duplicate IDs and missing prizes fail with the offending ID in the message.
- **A real old save.** The code from before the expansion (`e797582`) made a save. Its player bought everything, furnished their flat, won every trivia quiz (earning three set bonuses) and took all 15 personality quizzes. The save also has 53 avatars that together use every old style and colour. It is now the fixture `tests/fixtures/pre-expansion-save.json`, loaded with `legacySave()` from `tests/helpers.ts`. `tests/saves.test.ts` checks that:
  - every ID in the save still exists
  - every placed item still passes today's placement rules
  - every old avatar is still valid and wearable
  - the player signs in with everything they had and enters their flat with every item in place
  - the player can still change clothes
- **Rewards at sign-in.** The review found that results from before a keepsake existed only earned it on a retake. Sign-in now settles every reward the player's results earn (see the [quiz rewards plan](plan-quiz-rewards.md#1-how-rewards-are-earned)). The old save's player signs in to 2 furniture keepsakes and 4 garments.

The first milestone is a small content drop that exercises the whole path from definition to play. Use one piece of furniture, one wearable, one floor or wall material, one object finish, one pet, one quiz using an existing format, and a second minigame. These are proposed acceptance examples. The team can choose the actual content when it schedules each piece.

## 1. Make content changes safe to ship

- Include `server/data/quizzes.ts` in version control. Verify a clean checkout can type-check, build, and run the rule tests before reorganizing the definitions.
- Replace exact catalogue and personality quiz counts in `tests/rules.test.ts` with checks on the definitions themselves. Check IDs for duplicates before building lookup maps. Validate starter inventory, starter materials, set members, bonuses, and activity prizes against the appropriate lists. Do the same for material patterns, finish roles, and pet definitions once they exist. Retain the existing placement, scoring, and reward tests.
- Treat IDs referenced by saved rooms, inventories, equipped looks, applied finishes, placed pets, and quiz results as permanent. Keep representative pre-expansion saves as test fixtures. When adding a field, supply its default when reading an old record. If an ID must change, migrate every stored reference together.

**Acceptance check.** Adding a valid definition passes without changing a count. A duplicate ID or missing prize fails with the offending ID in the message. An existing player can load their room, avatar, inventory, and quiz results.

## 2. Furniture and the catalogue

1. Fix catalogue cleanup in `client/src/ui/panels.ts`. Register the profile unsubscribe function through the modal's `onClose` option. Check the close button, Escape, and backdrop. After repeated open/close cycles, a profile update should redraw only the currently open catalogue.
2. Move furniture definitions from `shared/catalogue.ts` into theme files and share their model-part helpers. Keep the current catalogue exports as the entry point for the shop, renderer, placement rules, and economy. Preserve layout dimensions, IDs, and explicit set membership as the definitions move.
3. Let catalogue sections display items independently of set progress. The proposed Keepsakes section contains earned furniture with no completion bonus. It should be possible to add a shelf item without also defining a set or changing an existing player's progress.
4. Exercise the shop with a representative large theme. Record time to first visible cards and thumbnail jobs scheduled on open. Load thumbnails as cards approach the viewport and reuse the existing cache. Verify that switching tabs prioritizes the newly visible items.

**Acceptance check.** Author one new chair using a theme definition. Buy it, place it, rotate it, sit on it, and reload the room. Check its thumbnail in the shop and inventory. Repeat the catalogue performance check with the larger theme and record the before-and-after measurements.

**Furniture verification.** The Spindle Chair passed purchase, placement, rotation, sitting, and room reload through the game handlers and SQLite. The browser rendered the same thumbnail in the shop and inventory and loaded the last item after scrolling. The close button, Escape, and backdrop each released the catalogue's profile subscription. All 40 previously shipped definitions matched their originals, including model parts and placement dimensions.

The benchmark used 200 cabin cards in headless Chrome with software WebGL, alternating three runs of each implementation with an empty thumbnail cache on each navigation. Median time to lay out the first card in the viewport was 96 ms before and 98 ms after. Median time until the first shop thumbnail had its image source was 898 ms before and 711 ms after. The old catalogue requested 201 images up front, including the bonus. The new catalogue requested one for the first card and 13 total near the top before scrolling. All 200 card elements are still created on open.

## 3. Outfits and wardrobe ownership

1. Introduce shared garment definitions with a stable ID, display name, slot, availability, and rendering recipe. Port current tops and bottoms first. Derive editor choices, random starter looks, and style validation from these definitions. Keep current style IDs and colour selections valid.
2. Give the avatar renderer attachment points on the animated body. Start with the slot required by the first wearable. Support a custom builder for garments such as the hoodie that need special geometry. When introducing a one-piece outfit, specify how equipping and removing it affects the underlying top and bottom.
3. Separate validating the shape of a look from checking whether a player can equip it. Keep existing styles freely available. Add wardrobe ownership to the stored player and public-to-self profile, and enforce ownership in the server's avatar update handler. The editor should show which earned garments the player can wear. Random starter looks should draw from free styles.

**Acceptance check.** Load an old avatar, earn one accessory, equip it, and reconnect. Confirm another player sees it in the correct place while walking and sitting. Confirm an unowned accessory cannot be equipped and a player with an old save can still change clothes.

**Wardrobe verification.** The Rosy Neckerchief unlocks when Four Humours scores a Sanguine result. Returning players can earn it on a retake. The editor lists the earning condition until the player owns it. A two-player production-client check verified server rejection before earning, persistence after reconnecting, and the neck attachment on a visitor's screen during walking, sitting, and removal. The SQLite regression test also covers a saved player with no wardrobe field.

## 4. Materials and finishes

Materials today are whole-room floor and wall coverings (`MATERIALS_LIST` in `shared/catalogue.ts`, applied through `edit.material`). Finishes are the new kind: a texture applied to one placed object or one garment.

1. Move floor and wall materials into the same theme files as their furniture, keeping `MATERIALS` and `STARTER_MATERIALS` as the entry points. Check that every material's `pattern` has a recipe in `client/src/render/textures.ts` and that its `colors` count matches what the recipe reads. Keep a missing recipe from rendering as a blank surface: fail the definition check instead.
2. Give the shop and inventory thumbnails for materials the same lazy loading and cache as furniture, so a theme with many swatches doesn't stall the catalogue.
3. Add an optional `role` (`fabric`, `wood`, `metal`, `hard`, `glass`) to each `Part`, and tag the existing catalogue. Define finishes in their own list with an ID, name, fitting roles, pattern, colours, sheen, and source. A finish that fits no role on any catalogue item fails the definition check.
4. Store an optional `finish` on `PlacedItem` and `PlacedWallItem`, and per garment slot on `AvatarLook`. Only fabric finishes go on clothes. Add owned finishes to the stored player and public-to-self profile. A finish is unlimited once owned. Old layouts and looks read as having no finish.
5. Add an `edit.finish` handler that checks ownership, checks the item has a matching role, saves, and broadcasts the layout. In the renderer, swap materials only on parts whose role the finish fits, and share textures between objects with the same finish. In Decorate, add a finish strip to the selected-item toolbar, with "Original" and an undo entry.

**Acceptance check.** Author one new floor material in a theme file and buy and apply it. Earn one finish, apply it to a sofa and a lamp, and confirm only the fitting parts change. Reload, and confirm a visitor sees the same finish. Confirm the server rejects an unowned finish and a finish with no matching role. Rooms saved before finishes existed load unchanged.

**Materials and finishes verification.** Seafoam Checkerboard costs 75 pebbles. The shop and Decorate drawer both loaded its swatch, and the purchased floor appeared in the visitor's room snapshot. Fair Splitter in Conflict Style unlocked Dip-Dye. A two-player Chrome check confirmed that sofa upholstery and the Shell Lamp's hard surfaces shared the finish material while the wooden feet, brass stem, and glowing shade retained their original materials. Undo restored the original finish. The server rejected an unearned finish, a finish on an incompatible stool, and a visitor's attempt to edit the room. The floor, sofa, lamp, wall item, garment finish, and ownership record all survived a SQLite server restart.

## 5. Pets

Pets are owned creatures that live in a room and wander it on their own. They don't follow players. A pet stays in the room it was placed in, whether or not its owner is there.

1. **Definitions.** Add a pet list with an ID, name, description, model parts (built with the furniture helpers, with named groups for animated parts such as head, tail and legs), walk speed, idle behaviours, price or source, and an optional bed or bowl furniture ID it likes to visit. Define pets in theme files like furniture.
2. **Ownership and placement.** Pets are inventory items. Placing one from Decorate stores it in the room layout as `pets: { uid, def, x, z }[]`, where `x, z` is its home tile. Picking it up returns it to the inventory. Cap pets per room (start with 3) and reject placement on a blocked tile. Old layouts read as having no pets. Pets can only be placed in apartments (`kind: 'apartment'`), never in public rooms such as the Court.
3. **Wandering on the server.** The server owns pet movement so every visitor sees the same thing. Rooms are only loaded while occupied, so pets only move while someone is watching. Push a pet hook onto `Game.onTick` in `server/game.ts`, the once-a-second hook list over live rooms that weather already uses, rather than adding a timer. Each pet alternates between walking and idling. To walk, it picks a reachable tile within a few tiles of where it is, biased back towards home or its liked furniture, and uses `findPath` with the room's blocked tiles. It never stands in the doorway. To idle, it chooses a behaviour (sit, sleep, sniff, groom) for a few seconds. Avatars don't block pets and pets don't block avatars or placement.
4. **Messages.** Reuse the avatar movement format: a `pet.move` with `from`, `path` and `start`, and a `pet.idle` with the behaviour. Include pets and their current paths in the room snapshot so arrivals see them mid-walk. When a layout changes, re-plan any pet whose path or tile is now blocked, and send a pet home if its tile no longer exists.
5. **Rendering and interaction.** Interpolate pets with `positionAlong`, like avatars, and animate walk and idle states. Clicking a pet shows its name and owner and plays a small reaction for everyone (a purr, a wag). Keep pets out of seat and floor picking so they don't stop players clicking furniture behind them.

**Acceptance check.** Author one pet, buy it, place it, and watch it wander for several minutes without walking through furniture, leaving the floor, or blocking the door. Two visitors in the room see it at the same tile. Move a sofa onto its path and it re-plans. Leave and re-enter the room, and it is still there. Rooms saved before pets existed load unchanged, and a fourth pet is rejected.

**Pet verification.** The Clover Rabbit costs 65 pebbles in Catalogue > Pets. Owners choose its home tile or return it to inventory in Decorate > Pets. It favours the Knitted Rug. A two-player production-client check verified the thumbnail, purchase, placement, matching server-timed movement in the visitor's apartment view, and removal on pickup. A five-minute simulated walk checked furniture and doorway clearance, including an edit across an active route. SQLite-backed handler tests cover old rooms, greetings, the three-pet cap, inventory counts, and re-entry after the apartment unloads.

## 6. Trivia and personality quizzes

1. Split trivia into one server-side definition file per quiz. Keep public menu metadata and question delivery flowing through the existing quiz handlers. Split personality definitions by quiz, retaining the shared scorer and current quiz and outcome IDs.
2. Validate each format. For trivia, check a positive draw count within the bank size, valid answer indices, and reward bands that cover every score. For personality quizzes, check scoring keys, declared outcomes, and any configured outcome-to-prize references. Keep answer keys out of client bundles and quiz-start responses.
3. For the proposed personality keepsakes, connect outcome rewards to the existing grant and profile-update flow after the relevant reward type supports ownership. Ship one outcome end to end before populating the table. Use the reward plan's first-result, retake, and birthday rules as acceptance cases. Finish prizes wait on the finish support in section 4. If pets become prizes later, they go through the same grant flow as furniture.

**Acceptance check.** A new trivia quiz using the current format appears in Play and pays its configured award without menu or scoring edits. A new personality quiz using an existing scorer displays and saves its result. Retaking it updates the player card and grants only the rewards due under its rules.

**Quiz authoring verification.** Trivia banks live in `server/data/trivia/` and register in `server/data/quizzes.ts`. Personality definitions live in `shared/personas/` and register in `shared/personality.ts`. Baker's Dozen draws four questions and pays 45 pebbles for a perfect first run. Market Day uses the existing highest-score format and updates the player card on retakes. The original four banks and fifteen personality definitions matched their pre-split contents. No trivia question text appeared in the production client bundle.

Four Letters now awards the Paper Lantern Floor Lamp for INFJ and the Card-Index Cabinet for ISTJ. Both appear in Catalogue > Keepsakes. The server records the time a quiz actually grants a new cosmetic. Regression tests cover immediate first awards, retakes just before and at the seven-day boundary, retained ownership, and the once-ever rule for future birthday prizes.

## 7. Minigames

1. Use Tide Pool Pairs to define the game listing. Give it an ID, title, summary, prize, and the rule values displayed to players. Generate the Play card from those values so changing the time limit or winning threshold also updates the instructions.
2. Keep a client registry mapping game IDs to launch functions. Group each game's server handlers and rules in its own module and compose them in `server/game.ts`. Retain typed game-specific messages in `shared/protocol.ts`, server-owned scoring, and the common economy grant path.
3. Establish the session lifecycle with the second game. Define start, allowed actions, completion, expiry, and abandonment. Release expired sessions even when the player never sends another action. Verify finishing a session twice can pay only once.

**Acceptance check.** Register a second game with different mechanics. It appears in Play without a bespoke menu card. Both games start, expire, and award prizes independently, and existing Memory clients can still use the same messages.

**Minigame verification.**

*Listing.* Each game is listed in `shared/minigames.ts`: an ID, title, colour, prize, rules, the rule that sets the winning threshold, and a card function that writes the Play text from those rules. The Play panel builds both cards from the listing. A test checks three things for every game: the card and the prize's label quote the current winning threshold, and changing that rule changes the instructions.

*Modules.* Server handlers live in `server/minigames/` (`memory.ts`, `chimes.ts`) and are composed in `index.ts`. `server/game.ts` spreads them in, with each request acting for the connected player through `saveUser`. The client registry `client/src/games/registry.ts` maps game IDs to screens.

*Lifecycle.* Every session follows the same lifecycle (`server/minigames/sessions.ts`):
- **Start:** each player has one live session per game. Starting again abandons the old one, unpaid.
- **Actions:** only allowed while the session is live.
- **Completion:** settles once. A second finish is refused, and the tokens don't change.
- **Expiry:** a sweep on `Game.onTick` releases a session once its deadline and 30 seconds of grace have passed, even if the player never sends another message. It isn't paid.
- **Abandonment:** disconnecting releases a player's sessions, unpaid.

*Second game.* Wind Chimes is a listen-and-repeat game. The server writes the tune, extends it by one note per round and gives each round a deadline. It checks each full playback and pays 3 pebbles per note of the longest tune played back. Playing back a 9-note tune wins the Chime Mobile, a wall keepsake, once. The game ends at 12 notes.

*Checks.* A headless Chrome check opened Play and saw both generated cards. It answered one Wind Chimes round correctly and the tune grew from 3 to 4 notes. A deliberate wrong note then replayed the correct tune and paid 9 pebbles, saved to SQLite. Tests cover:
- perfect runs, including the prize being won only once
- wrong notes, late answers and malformed answers
- restarting, expiry inside and after the grace period, and disconnects
- paying only once
- the original `memory.*` messages through the composed game handlers

Tide Pool Pairs keeps its messages, rules and rewards. Its +4 and +10 move tiers are now worked out from `perfectMoves`.

## Delivery order

Land the content checks and catalogue cleanup first. Furniture, floor and wall materials, and quiz authoring can then proceed in parallel with the wardrobe work. Start finishes after part roles are tagged, and pets after the room layout can store them. Neither depends on the wardrobe. Trial a furniture keepsake first, followed by a wearable once ownership and equipping work. Ship one finish and one pet before adding more of either. Schedule the minigame registry alongside the second playable game so its interface reflects two real examples. Expand to the full reward catalogue after these small releases demonstrate saving, reconnecting, and awarding content correctly.

The existing reward design supplies the proposed content and earning rules. [Personality quiz rewards](plan-quiz-rewards.md)
