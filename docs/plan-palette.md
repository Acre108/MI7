# The Lamplight & Plum palette

Lamplight & Plum is the permanent game palette. See the [original design proposal](https://claude.ai/artifact/YJUkW2arv69bPmQAZQ7jpi).

## Why

The writing is already for this part of Twitter (Port Schelling, Upper Jhana, Kiki & Bouba), but the pastels could belong to any cosy game, and most coloured buttons failed WCAG AA (white on the coral button was 2.2:1). On the community's own hex map TPOT sits in plum, and its camp is cabins, fairy lights and fireflies. So: plum for identity, lamplight gold for what's selected or earned, dusk as the signature hour.

## Decided

- Nunito stays for the interface. Fraunces sets names (room names, speakers, headings, persona results) and IBM Plex Mono sets counts. All three are bundled from npm.
- Night goes deep plum, not near-black.
- A gilded tier (gold leaf and lapis on vellum) for a few rare things.
- The daytime stage is dusty mauve, as a trial.

## How it works

- **Nothing saved changes.** Furniture, materials, garments and hair keep their stored hex values (avatar.ts checks hair by exact value). The palette is applied when drawing.
- `shared/palette.ts` holds `DUSK_PAL`, a hand-tuned partner for each shared `PAL` colour. `paletteColour(hex)` uses these partners or applies an OKLCH rule that reduces lightness, slightly raises chroma and leans near-greys toward plum. It preserves skin and `GILDED` colours. `DUSK_ITEM_COLOURS` gives individual items a colourway by ID.
- `client/src/render/style.ts` applies the palette and sets the lighting.
  - `tone()` applies the palette in every look; `paletteTone()` applies only the palette (avatars, finishes, backdrop).
  - `lightBalance()` gives dusk rooms a plum floor bounce and a gold sun.
  - `indoorStage()` paints the stage behind indoor rooms by the hour (`DUSK_STAGE`: mauve by day, ember into plum at twilight, aubergine at night).
  - `GROUND_TINT` deepens outdoor ground textures with a light plum multiply.
- **What's drawn through it:** furniture parts (models.ts), floor and wall materials (textures.ts), garment finishes, avatar materials, backdrop scenery, door trim, and the region map's parts.
- **Rooms** (world.ts): indoor rooms get a plum skirting and frieze with gold motifs, plum wall caps and a plum plinth. Outdoor walls keep their cream caps.
- **Skies** (weather.ts): `plumGrade` leans every outdoor sky, and the fog and window views that share its colours, toward plum, and much further toward aubergine after dark. Outdoor nights get a plum-violet fill and a lilac moon (`NIGHT_DUSK`) instead of blue.
- `lightBalance('outdoor')` uses less fill and more sun than indoors, so streets keep their shading by day. `GROUND_TINT` is close to neutral, so grass stays green.
- **Buildings after dark** (models.ts): most of a building's window glass glows warm at night (`setBuildingGlow`), a fixed few stay dark, so high streets look lived in.
- `styles.css` defines the interface tokens in `:root`. Panels and controls have a fine ink rule. The night clock goes aubergine.
- **Motifs** (`ICONS` in dom.ts):
  - the sparkle on "New" chips and reward headings
  - the hexagon on settlement pins
  - fireflies on the loading screen
  - the lantern string on dividers
- The gilded tier (`.gilded`) covers minigame prizes, persona result cards, and the Upper Jhana chapel and its altar (lapis roof and spire, gold louvres and runner).
- **Copy:**
  - the chat box says "You can just say things…"
  - the Outside button's tooltip says "Touch grass"
  - Wind Chimes' timeout says "Out of time. Imagine Sisyphus happy."
  - an empty guestbook asks visitors to "Practise good reply game and say hello."

## Left out

- **Liking a speech bubble before replying** needs a new protocol message, server handling and a rate limit, so it's a feature of its own rather than part of the palette.
- Go and Reversi boards use their own wood and felt colours.

## Checks done

Showroom renders in dusk:
- the flat at noon, and at night from another side
- the Court at noon and in rain at dusk
- Chapel Lane, the chapel and the altar
- a balcony
- the Roof Terrace at dusk from another side
- a low-poly flat, the Common Room at night, Willow Lane on a cloudy day, a cottage garden
- the full showroom

## Tests

`tests/palette.test.ts` checks that the `PAL` partners stay distinct, skin and gilded colours retain their original values, light materials deepen, and every tested CSS text pair reaches 4.5:1.
