# Plan: homes, corridors and gardens

**Status:** all built and tested (§7), with two follow-ups since: the starter studio is gone, and flats are on every floor. Shared streets outside houses were decided on 30 November (open questions).

Where the build differs from the plan:
- **No shape versions.** `fitLayout` places every saved piece again whenever a room loads, and returns what no longer fits. It's cheap, and it catches every kind of change, so there's nothing to version (§5.3).
- **The backdrop's storeys are 3.0**, the rooms' height, not the other way round. The backdrop is only scenery, so nothing saved changed (§5.4).
- **Gardens are one bay wide** (7 tiles), so they line up with the neighbours' gardens in the backdrop. The houses themselves are wider than a bay inside; the backdrop's buildings aren't redrawn to match.
- **The starter studio is gone.** New players start in a city flat in Pebble Court's own block, and anyone still in a studio has it turned into one when it loads (`RETIRED_SHAPES`). What doesn't fit goes back to their inventory, through `fitLayout`.
- **Flats are on every floor**, from the first to the one under the roof (floors 1–4 in the city), not just the second. Each floor of a building has its own corridor, and the lift lists the others. A building fills its floors from the lowest. Homes saved without a floor are on the second.
- **Windows in the south and east walls** are listed in a shape's `windows` like any other, so each home places its own; automatic glazing is the fallback.

All the open questions were settled with the recommendations below, plus: the starter studio stays as it is, the backdrop changes height to match the rooms, and corridor doors carry name plates.

**Scope:** redesign every home once, now that rooms can be closed in on all four sides, have built-in windows, and look out on a backdrop. A home becomes a small set of linked rooms instead of one box:

- **Flats** open onto a shared corridor at the front and a balcony at the back. A lift at the end of the corridor takes people out.
- **Houses** open onto a garden or yard at the back and have stairs up to a first floor. The front door takes people out.

The aim is to redesign each room only once. So milestone 0 builds everything the new rooms depend on before any room is drawn again.

---

## 1. The brief

**Decided:**
- **Flats:** a balcony on the south side and the front door on the north, or the other way round for flats on the far side of the block.
- **Corridors** are shared by the flats along them. At the end, a lift door takes people either to a social space in the building (to be built) or to a menu of local places.
- **Houses:** ground-floor homes (terraced houses, cottages, farmhouses) connect to a garden or yard.
- **Stairs** in houses lead up to the floor above.

---

## 2. Flats

### A block, floor by floor

Each building's flats sit on either side of one corridor that runs along the building. The flats facing the street have their balcony over the street. Those facing the back look over the inside of the block.

```
                 the back of the block (in Port Schelling: down into the Court)
   ┌────────┬────────┬────────┬────────┐
   │ flat   │ flat   │ flat   │ flat   │   back flats: balcony north, door south
   │ ▲balc. │        │        │        │
   ├─door───┴─door───┴─door───┴─door───┼────┐
   │ corridor (shared)                 │lift│
   ├─door───┬─door───┬─door───┬─door───┼────┘
   │ flat   │        │        │        │   street flats: door north, balcony south
   │ ▼balc. │        │        │        │
   └────────┴────────┴────────┴────────┘
                 the street
```

- **One bay per flat.** A building is `baysPerBuilding` bays wide (four in the city), so a corridor serves up to eight flats: four on each side.
- **Party walls.** East and west are neighbours: no windows. All the flat's windows are on its balcony side. The corridor side has only the front door.
- **Everyone stays on the second floor**, as balconies are now, so the backdrop's single storey still holds. More floors could come later by adding a storey to the address.

### Addresses gain a side

An address becomes `{ place, building, bay, side }`, with `side` either `'street'` or `'back'`.
- Existing homes get `'street'`, so everyone keeps the view they have.
- `freeAddress` fills street flats before back flats in each building, so a building fills both sides before the street grows.
- **The back's backdrop.** In Port Schelling, the back of the block is the Court, so a back flat's balcony looks down into the real courtyard with the block's other wings opposite. Other places with flats would need their own back view (gardens, yards). Today only Port Schelling has flats, plus the starter studio (§6).

### The corridor

- **A shared room per building:** `corridor:<place>:<building>`, made the first time anyone needs it, the way balconies are.
- **Size.** About 3 tiles deep and as long as the building (32 tiles in the city), with the camera following the player (rule 6).
- **Doors.**
  - Each flat's front door is on the side its flat is on.
  - Each door has a name plate with the home's name, and looks closed when that home is locked.
  - Walking into a door runs the walk-through (`ui/doorway.ts`), with the home's own access rules.
- **The lift** is a door at one end. It opens the "where to?" menu (§4).
- **Lighting.** Ceiling lamps, a window at each end, a runner carpet, and maybe a plant and a noticeboard by the lift. It should feel lived in, not like a hotel.

**Open:**
- Who may stand in a corridor? Anyone, or only residents and their visitors?
- Should visiting someone from the directory still drop you straight into their flat, or at their door in the corridor?

My recommendation: anyone, and keep straight in. The corridor is somewhere you happen to meet neighbours, not a gate.

---

## 3. Houses

### Ground floor, garden and upstairs

```
   street ──front door──┐
   ┌────────────────────┴──┐
   │ ground floor          │   kitchen, living room
   │        stairs ▲       │
   └──back door────────────┘
   ┌───────────────────────┐
   │ garden or yard        │   outdoor, ground level
   └───────────────────────┘
   upstairs (same footprint): bedrooms, bathroom, the top of the stairs
```

- **Terraced houses:** a small walled back yard. Party walls east and west, the street at the front.
- **Cottages:** a cottage garden with beds, a path and a gate.
- **Farmhouses:** a farmyard or kitchen garden with fields beyond.
- **Gardens** are outdoor rooms built like the Court: ground letters from `GROUND`, low hedges or fences on the open sides (rule 2), seasons, weather and air doodads. They take the garden and weather shelves, as balconies do.
- **The backdrop sits at ground level:** neighbours' gardens over the fences, with the back of the house itself behind you, both floors and its roof. That's new: today every backdrop puts the room on the second floor. The house's own back wall shows the ground floor's and the upstairs' built-in windows, extending `windowsSeenFrom` to two storeys.
- **The front door** opens the "where to?" menu (§4). The street isn't a room, at least for now.

### Stairs

- **A fixed piece, like a door.** A flight against a wall, with its footprint kept clear by placement, as door tiles are. Stairs are tall, so they go against a back wall (rule 5).
- **Walking onto the bottom step** runs a stairs version of the walk-through: the player climbs, the camera rises, and the floor above opens out.
- **Upstairs** has the same footprint and outside sides as the ground floor. The stairs arrive through an opening in the floor with a railing round it, at the same x and z.
- **Room ids follow the balcony's pattern:** `<home>~upstairs` and `<home>~garden`, each owned with the home and visited on its terms.

**Open: what happens to houses' balconies?** Every house has one today, possibly decorated. Either:
- **Keep a balcony off the upstairs** in houses where it suits (terraced houses). That needs the backdrop at first-floor height.
- **Retire house balconies** and move their pieces to the new garden where they fit, or to the inventory.

My recommendation: retire them for cottages and farmhouses, and keep them upstairs for terraced houses. That keeps players' decorating wherever it still makes sense.

---

## 4. Going out: the lift and the front door

The lift (flats) and the front door (houses) both open one **"where to?"** panel:

- **This building** (lift only): your corridor, and the building's social space (below).
- **Around here:** the place's public rooms, from `PUBLIC_PLACE`. In Port Schelling that's the Court (ground floor) and the Roof Terrace (top floor), which already belong to the block.
- **Further afield:** opens the region map and directory that exist now (`ui/settle.ts`).

Picking a place plays a short transition: lift doors closing, a floor counter and a chime, or the front door opening onto daylight. Then you arrive at that room's door.

### The building's social space

**Open:** one per building, one per block, or one per place? My recommendation is **one per place** (in Port Schelling, say, "the Common Room": a lounge with a noticeboard, post boxes and a kettle), reached from every building's lift. One per building would mostly sit empty. One per place keeps it busy and works for houses too, via the front door's menu. It's a public room like the Lantern House (rules 1–7), registered in `PUBLIC_LAYOUTS`.

Build the panel first with the places that exist, and add the social space as its own milestone.

---

## 5. Milestone 0: foundations

Build these first, so every room is redrawn once.

1. **Doors on any side.** A flat needs doors on opposite sides, and real walls are only north and west. So the scenery walls on the south and east sides must take doors too: cut-outs, frames, leaves, the lit passage behind (`buildBeyond`), and arrival.
   - **Code that assumes north and west:** the first step through a door (`Game.enter`), `doorScreen`, `arriveThrough`, the door clean-up, and the rules test.
   - Wall items still go only on the north and west walls.
2. **One table of links.** Generalise `balconyLink` into a list of each room's doors and where each goes: corridor, balcony, garden, upstairs, downstairs, lift, out.
   - The HUD buttons, door clicks, `walkThrough` and the server's arrival door all read the table.
   - The stairs and the lift are entries in it.
3. **Versioned shapes and a fit-or-return clean-up.** Each shape gets a `version`. When a home loads with an older one, anything that no longer fits goes back to the owner's inventory:
   - off the floor
   - across a new partition
   - in a doorway, on the stairs, or over a window

   Bought-back pieces stay pebbles. This replaces `clearFixtures` and runs once per change. It's what makes the redesign safe for everyone's saved homes.
4. **The building grid.**
   - **Height:** a room is 3.0 high (6 rows of 0.5) but a backdrop storey is 3.2. Pick one so the inside and the outside line up.
   - **Width:** make a flat one bay wide (8 tiles; it's 9 now).
   - **Depth:** grow the city building's depth in the backdrop table to hold two flats and a corridor (about 17 tiles; it's 9 now, which is only scenery).
5. **Windows that suit the building.**
   - **Styles:** window pieces per facade style (city sash, cottage casement, porthole), matching the backdrop's facade windows.
   - **Views:** the painted view comes from what each side faces in the backdrop (street, Court, gardens, sea, fields), not from the window piece. Today every home shows woods.
6. **Transitions.** Variants of the walk-through for stairs (climb and rise), the lift (doors, counter, chime) and the front door out.

---

## 6. Migrating existing homes

- **City flats** become street flats on the same address, with the new flat shape. The fit-or-return pass returns anything in the way. Their balconies stay where they are and keep their pieces.
- **Houses** get their new ground floor, an empty upstairs and an empty garden. Balconies follow the open decision in §3.
- **The starter studio.** **Open:** keep it as it is, or make it a flat in a starter block with its own corridor? Old saves fill its walls, so any redesign pushes their wall pieces into the inventory. That's safe with the fit-or-return pass, but it's the change most players would notice.
- **Moving house** (`rehouse`) packs the home, the upstairs and the outdoor room into the inventory, as it does for the home and balcony now.

---

## 7. Milestones

0. ✅ **Foundations** (§5). Doors on any side, links, `fitLayout`, the building grid, window styles and views. The lift's and the stairs' transitions use the walk-through as it is: the lift's doors slide open onto the panel, and stairs reveal from the stairs.
1. ✅ **Flats.** New flat shapes (street and back), address sides, the shared corridor, and the lift with the "where to?" panel listing the places that exist. Plus the back-of-block backdrop for Port Schelling, looking into the Court.
2. ✅ **Houses' ground floors and gardens.** New ground floors, gardens and yards, the ground-level backdrop, and the front door's panel.
3. ✅ **Upstairs.** Stairs, upstairs rooms, and the two-storey back of the house in the garden backdrop.
4. ✅ **The social space.** One per place, on the lift and front-door panels.
5. ✅ **Migration and clean-up.** House balconies are handled, old layouts fit themselves on load, and the starter studio is retired. House balconies, the starter studio, and retiring the old shapes once every save has moved on.

Each milestone ends with the four-view check in AGENTS.md and the tests below.

---

## 8. Checks

**Tests** (each checked by breaking the code it guards):
- **Doors and links:**
  - every door on every side opens onto floor and is reachable
  - every link leads to a room that exists and links back
  - arrivals step inward on every side
- **Fit-or-return:** a home saved on an older shape loads with nothing off the floor, across a partition, or over a door, stairs or window, and everything removed is back in the inventory.
- **Addresses:** street flats fill before back flats, every flat on a corridor has a door in it, and no two homes share a door.
- **Corridors:** made on first use. A locked home's door won't open for strangers. The lift's panel lists only that place's rooms.
- **Houses:** every house has a garden or yard and stairs. The top and bottom of the stairs line up, and the garden passes the outdoor ground checks.
- **Saves:** the pre-expansion save and a pre-redesign flat and house both load.

**In the browser:** each new room in the showroom through all four views, by day and night, and walked through every door, the stairs and the lift.

---

## Open questions

All settled:
1. **Corridors** are open to anyone.
2. **Visits from the directory** still arrive in the flat.
3. **House balconies:** terraced houses keep theirs, off the upstairs. Cottages and farmhouses gave theirs up; what was on them went back to the inventory (`retireBalcony`). The plan said "to the garden", but the inventory is simpler and nothing is lost.
4. **The social space** is one Common Room per place.
5. **The starter studio** was left at first, then retired: everyone starts in a flat.
6. **Height:** the backdrop's storeys are now 3.0, the rooms' height.
7. **Name plates** are on.
8. **Shared streets:** tried on 30 November and dropped. With a street outside, one house had three doors out onto three different-looking streets. The front door opens the "where to?" panel. Instead, a terraced house's balcony and its garden now show the same building: the balcony is on the first floor, off the upstairs (`HOUSE_BALCONY_STOREY`), and the garden's house takes the place row's storeys, depth, bays and facade, so the two are its front and back.
