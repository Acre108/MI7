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

1. **Put walls only on the north and west edges.** An x-axis wall goes at `z: 0` and a z-axis wall at `x: 0`. A wall anywhere else blocks the view instead of cutting away. The door's first step (`Game.enter`) relies on the same rule. The `rooms have walls only where they can cut away` test enforces it. If a location needs an enclosed south or east side, change the wall model and that test first.
2. **Close the open edges with something low.** Use a hedge, fence or the diorama base's lip, not a wall. The Court's hedge (`setRoom`) is the example to follow. Open edges come to the front when the view turns.
3. **Make buildings and big structures furniture.** Floor items with an accurate `height` let the fade work. Set `height` to the model's real top, roof and chimney included. An under-reported height means the building never fades and hides the player.
4. **Model all four sides.** Give buildings finished backs and sides, roofs on every face, and no flat cardboard fronts. Don't rely on something visible from one side only, such as a sign's text, to tell players anything.
5. **Keep tall pieces indoors near the back walls.** Indoor furniture never fades, so an item taller than about 1.8 in the middle of a flat hides things in two of the four views.
6. **Large areas need a camera that follows the player.** Set `followPlayer: true` on the shape, as Willow Lane does, so the camera follows the player and panning reaches every corner from every view.
7. **Split a location into rooms with `partitions`, not `walls`.** The Lantern House (`shared/lanternHouse.ts`) is the example to follow.
   - A partition sits on a grid line and lists its doorway slots in `doors`.
   - It blocks walking except at those doorways (`wallBetween`), and furniture can't straddle it.
   - Keep the tiles on both sides of each doorway clear.
   - Name the rooms in `areas`. Each area can have its own `floor`, and the room card shows which room the player is in.
8. **Outdoor shapes need ground data.** Set `outdoor: true` and give every row of `ground` the shape's full width. Keep water and planting beds out of `mask`, so they're drawn but nobody walks on them.

### Checking a new location

- **Furniture:** open `/?showroom&theme=<theme>` and press Q/E through all four views.
- **Rooms:** walk in, and press the rotate button four times from the door and from the middle. With interior walls, also stand just behind each wall. Each time, check that:
  - the player stays visible
  - nothing tall is left solid in front of them
  - walls facing the camera are stubs
  - no unfinished back faces or bare edges show
- Run `npm test`. The wall-placement and room tests cover rule 1 and check that the fixed pieces fit and every tile can be reached.

## Working alongside other agents

Several agents often share this working tree at once. Re-read a file before editing it, and never revert changes you didn't make. When you change a shared file (`world.ts`, `game.ts`, `types.ts`, `hud.ts`), tell any other active sessions what you added.
