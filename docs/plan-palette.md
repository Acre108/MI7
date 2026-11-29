# The Lamplight & Plum palette

**Status (29 November 2026):** the default. A browser that has chosen pastel keeps it. The palette button under the low-poly button in the view controls switches between the two, and `?palette=dusk` or `?palette=pastel` overrides that. The full proposal, with the design language, is at https://claude.ai/artifact/YJUkW2arv69bPmQAZQ7jpi.

## Why

The writing is already for this part of Twitter (Port Schelling, Upper Jhana, Kiki & Bouba), but the pastels could belong to any cosy game, and most coloured buttons failed WCAG AA (white on the coral button was 2.2:1). On the community's own hex map TPOT sits in plum, and its camp is cabins, fairy lights and fireflies. So: plum for identity, lamplight gold for what's selected or earned, dusk as the signature hour.

## Decided

- Nunito stays for the interface. Fraunces sets names (room names, speakers, headings, persona results) and IBM Plex Mono sets counts. All three are bundled from npm.
- Night goes deep plum, not near-black.
- A gilded tier (gold leaf and lapis on vellum) for a few rare things.
- The daytime stage is dusty mauve, as a trial.

## How it works

- **Nothing saved changes.** Furniture, materials, garments and hair keep their stored hex values (avatar.ts checks hair by exact value). The palette is applied when drawing.
- **`shared/palette.ts`** holds the palette ids, `DUSK_PAL` (a hand-tuned partner for each of the 36 `PAL` colours) and `duskRule`, one OKLCH rule for every other colour: light tones drop by up to 0.15 in lightness and chroma rises slightly (fitted to the hand-tuned pairs), and near-greys lean toward plum. Skin and the `GILDED` colours are never remapped. `paletteColour(hex, palette)` is the one entry point. `DUSK_ITEM_COLOURS` gives single items a dusk colourway by id.
- **`client/src/render/style.ts`** keeps `style.palette`, remembered in `localStorage` (`pc.palette`) and set on the root element as `data-palette`.
  - `tone()` applies the palette in every look; `paletteTone()` applies only the palette (avatars, finishes, backdrop).
  - `styleKey()` includes the palette, so caches rebuild.
  - `lightBalance()` gives dusk rooms a plum floor bounce and a gold sun.
  - `indoorStage()` paints the stage behind indoor rooms by the hour (`DUSK_STAGE`: mauve by day, ember into plum at twilight, aubergine at night).
  - `groundTint()` deepens outdoor ground textures with a light plum multiply.
- **What's drawn through it:** furniture parts (models.ts), floor and wall materials (textures.ts), garment finishes, avatar materials, backdrop scenery, door trim, and the region map's parts.
- **Rooms** (world.ts): indoor rooms get a plum skirting and frieze with gold motifs, plum wall caps and a plum plinth. Outdoor walls keep their cream caps.
- **Skies** (weather.ts): `plumGrade` leans every outdoor sky, and the fog and window views that share its colours, toward plum, and much further toward aubergine after dark. Outdoor nights get a plum-violet fill and a lilac moon (`NIGHT_DUSK`) instead of blue.
- **Outdoor light** (`lightBalance('outdoor')`): less flat fill and more sun than indoors, so streets keep their shading by day. `groundTint` is a near-neutral deepening, so grass stays green.
- **Buildings after dark** (models.ts): most of a building's window glass glows warm at night (`setBuildingGlow`), a fixed few stay dark, so high streets look lived in.
- **The interface** (styles.css): semantic tokens in `:root` keep the pastel values, and `:root[data-palette="dusk"]` redefines them. Dusk panels and controls get a fine ink rule. The night clock goes aubergine.
- **Motifs** (`ICONS` in dom.ts):
  - the sparkle on "New" chips and reward headings
  - the hexagon on settlement pins
  - fireflies on the loading screen
  - the lantern string on dividers
- **Gilded tier** (`.gilded`, dusk only): minigame-prize rewards, persona result cards, and the Upper Jhana chapel and its altar (lapis roof and spire, gold louvres and runner).
- **Copy:**
  - the chat box says "You can just say things…"
  - the Outside button's tooltip says "Touch grass"
  - Wind Chimes' timeout says "Out of time. Imagine Sisyphus happy."
  - an empty guestbook asks visitors to "Practise good reply game and say hello."

## Left out

- **Liking a speech bubble before replying** needs a new protocol message, server handling and a rate limit, so it's a feature of its own rather than part of the palette.
- **Game boards** (Go, Reversi) keep their own wood and felt colours in both palettes.

## Checks done

Showroom renders in dusk:
- the flat at noon, and at night from another side
- the Court at noon and in rain at dusk
- Chapel Lane, the chapel and the altar
- a balcony
- the Roof Terrace at dusk from another side
- a low-poly flat, the Common Room at night, Willow Lane on a cloudy day, a cottage garden
- the full showroom

Pastel was compared at noon on the flat, the balcony and the chapel.

## Tests

`tests/palette.test.ts` checks that every `PAL` colour has a distinct dusk partner, that pastel changes nothing, that skin is never touched, that the rule deepens light material colours, and that every dusk text pair in styles.css reaches 4.5:1.
