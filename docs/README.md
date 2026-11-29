# Plans

Pebble Court's design plans, what state each one is in, and the decisions still open. Update this page, and the date, when a plan's status changes.

Last updated 29 November 2026 with the regional shop rollout.

| Plan | Status | Still to do |
| --- | --- | --- |
| [Catalogue and shops across the region](plan-catalogue-shops.md) | Implemented | Check the new streets and catalogue-to-shop flow from all four views, with mouse, touch and keyboard. |
| [Kudos and the work stand](plan-kudos.md) | Implemented | Playtest the weekly allowance, gift limit and first earned reward. |
| [Pixel Paint](plan-pixel-art.md) | Implemented | Playtest the time to display a framed picture or a repeating rug tile on mouse and touch. |
| [Content expansion](plan-content-expansion.md) | Done and reviewed. A real pre-expansion save is now a test fixture | Nothing |
| [Weather and outdoor areas](plan-weather.md) | Built in full, with the Roof Terrace and balconies | Nothing. The open questions on seasons and gameplay are listed below. |
| [Personality quiz rewards](plan-quiz-rewards.md) | Started: 4 of 88 rewards. Rule settled: pebbles on the first take, the keepsake follows the latest result (checked again at every sign-in), retakes are weekly | The rest of the furniture keepsakes (35 planned), clothing (26) and finishes (27). |
| [Quiz quality and rewards](plan-quizzes.md) | Quality pass done: 10 personality quizzes rewritten or tidied, 4 trivia quizzes rewritten, answers shuffled. Ratings in sections 2–3, style guide for agents in section 4 | Playtest the rewrites. Finish partial rewards (Four Humours, Conflict Style, Kiki & Bouba). Decide the Wordcel/S-N question |
| [Backdrops](plan-backdrops.md) | Milestones 1–4 built: every balcony looks out on its place's street, out of focus, from its home's own address. Moving house gives a fresh balcony | Milestone 5: backdrops for the Roof Terrace, the Court and Willow Lane |
| [Homes, corridors and gardens](plan-homes.md) | Built: flats either side of a shared corridor with a lift, houses with a garden or yard and stairs up, a Common Room in every place | Nothing. New players start in a city flat; flats are on floors 1–4 |
| [Backdrops for the shared outdoor places](plan-outdoor-backdrops.md) | The Court and the Roof Terrace built: the Court in its block with the neighbours' real balconies round it, the Roof Terrace on the quay over the harbour | Willow Lane, after a plan of its own for the village's central space |
| [Low-poly style](plan-low-poly-style.md) | Stage 1 built, awaiting review. Lighting mostly done | Stages 2–5: shared recipes, avatars and pets, public spaces, and each catalogue theme. Then lighting follow-ups and the release performance check. Its "Remaining items" section lists every item. |

## Decisions waiting on you

**Low-poly style**
- How strong should the surface patterns be? Compare them in `/?reference`.
- When should the style become the default? Decide after the release check.

**Quiz rewards**
- **Clothing colours:** should reward garments follow the player's chosen colours, or keep fixed signature colours?
- **Trading or gifting:** would keepsakes ever be traded or given between players?

**Weather**
- ~~Real seasons, or a faster game calendar?~~ Decided: real seasons, for the server's hemisphere, now visible in trees, grass and drifting petals and leaves (see the weather plan's open questions).
- Should weather ever matter to gameplay? Snowmen are the first step: built together in the snow, dressed with unlocked clothes, and gone when it melts (see the weather plan). Whether to go further, such as skating on frozen ponds, is still open.

**Backdrops**
- ~~Which storey are balconies on?~~ Decided: the second floor. Every resident gets their own address on the street, and moving house gives a fresh balcony.
- When someone moves, should their balcony pieces go back to the inventory, or move with them? Built as planned: they go back, matching the home.
- Should the neighbours' balconies show real neighbours' decorations? They have made-up ones for now.
- Is the blur right? It's two numbers in `render/backdrop.ts`, easy to make softer or sharper.

**Homes**
- ~~Corridors, visits, house balconies, the social space, room height, name plates~~ Decided and built (see the plan's open questions).
- ~~The starter studio~~ Retired: everyone starts in a city flat in Pebble Court's block. Flats are on every floor.

## Ideas that span plans

- **Day and night.** Built in `4ee1a92` (`shared/daytime.ts`, `client/src/render/daylight.ts`). The low-poly lighting follow-ups should be checked in the evening light as well.
- **Wardrobe attachment points.** Hats, neckwear and umbrellas (the left hand) use them. Some planned reward clothing needs more, such as feet.

## Built without a plan

Willow Lane and the Lantern House (`1365d54`) went in without a plan document. Their rules are recorded in [AGENTS.md](../AGENTS.md), which covers building locations to be seen from all four sides.
