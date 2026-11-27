# Plans

Pebble Court's design plans, what state each one is in, and the decisions still open. Update this page, and the date, when a plan's status changes.

Last updated: 27 November 2026 (content expansion reviewed; rewards now settle at sign-in. Not yet committed).

| Plan | Status | Still to do |
| --- | --- | --- |
| [Content expansion](plan-content-expansion.md) | Done and reviewed. A real pre-expansion save is now a test fixture | Nothing |
| [Weather and outdoor areas](plan-weather.md) | Built in full, with the Roof Terrace and balconies | Nothing. The open questions on seasons and gameplay are listed below. |
| [Personality quiz rewards](plan-quiz-rewards.md) | Started: 4 of 88 rewards. Rule settled: pebbles on the first take, the keepsake follows the latest result (checked again at every sign-in), retakes are weekly | The rest of the furniture keepsakes (35 planned), clothing (26) and finishes (27). |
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
- Should weather ever matter to gameplay, or stay cosmetic?

## Ideas that span plans

- **Day and night.** Built in `4ee1a92` (`shared/daytime.ts`, `client/src/render/daylight.ts`). The low-poly lighting follow-ups should be checked in the evening light as well.
- **Wardrobe attachment points.** Hats, neckwear and umbrellas (the left hand) use them. Some planned reward clothing needs more, such as feet.

## Built without a plan

Willow Lane and the Lantern House (`1365d54`) went in without a plan document. Their rules are recorded in [AGENTS.md](../AGENTS.md), which covers building locations to be seen from all four sides.
