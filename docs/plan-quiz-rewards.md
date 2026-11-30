# Plan: a reward for every personality result

**Status:** All 17 personality quizzes have their full set of rewards. Pebbles come with the first take, and the latest result determines the keepsakes. The Keepsakes catalogue shows furniture, clothing and finish swatches with their unlock requirements.

**Visual review pending:** rotate the furniture and outfits from all four sides at normal play zoom. Use `/?showroom&sign=aries` for Star Sign or filter furniture with `/?showroom&quiz=nine-points`, `quiz=court-set`, `quiz=houseplant` or `quiz=guest`. The Court Set preview seats a model in the Rocking Chair. Automated checks cover furniture bounds in both render styles, rewards for every saved outcome and the wardrobe slots.
**Scope:** 17 personality quizzes, 95 possible results, 179 reward items plus the four seasonal umbrellas. Four Letters and Star Sign each award a bundle for every result: one furniture piece, one chest piece (`top`), one hat and one leg piece (`bottom`). The 67 results from the other quizzes each award one item, and each Which Season? result also earns an umbrella.

| Category | Quizzes | Rewards |
| --- | --- | --- |
| **Furniture** (anything placed in a room: floor, table-top or wall) | Four Letters, Star Sign, Nine Points, Which Set Are You?, Which Houseplant?, What Kind of Guest? | 50 |
| **Clothing** (worn by avatars) | Four Letters, Star Sign, Which Season?, Four Humours, Lark or Owl, Social Battery | 98 |
| **Materials** (finishes that restyle furniture parts and clothes) | Work Compass, The Big Five, Conflict Style, Your Element, Four Styles, Market Day, Whose Rules? | 31 |

Four Letters and Star Sign get the most visible rewards: furniture for apartment visits and clothes for the Court. The furniture and three garments for each result share a silhouette, motif or palette. Each garment has its own wardrobe entry and can be worn on its own, with everyday clothes or with pieces from another quiz. Nine Points gets a series of distinctive floor lamps. Work Compass turns its trade motifs into finishes.

---

## 1. How rewards are earned

The point is a keepsake that says something true about you, and the risk is people answering dishonestly to collect the set. Personality quizzes have no right answers, so nothing stops a player picking options to steer the result. The rules below make honest play the easy path without trying to police it.

1. **Pebbles come once: the first time you take a quiz.** That's the existing 30.
2. **Your rewards always match your latest result.** You get every item for that result straight away. If a retake gives a different result, all rewards tied to the old result are taken back and the new result's rewards are given together:
   - **Furniture** leaves your inventory and disappears from your apartment. Anything stacked on it goes back to your inventory.
   - **A garment** leaves your wardrobe. If you're wearing it, only its slot falls back to the default: Tee for chest, Trousers for legs, and an empty slot for hats and accessories.
   - **A finish** is removed, and comes off any furniture or clothing wearing it.

   The result screen lists the items earned and names any removed items. If a retake gives the same result, existing items stay in place.
   
   **Sign-in applies the same check.** Each time a player signs in, the server gives them anything their current results earn that they don't have, and takes back anything their results no longer earn. Pieces released after a player got their result arrive without a retake, and players who took a quiz before its rewards existed get them too. A perfect latest trivia run also gets that quiz's prizes. Minigame prizes can't be checked, because best scores aren't stored.
3. **You can retake each quiz once a week.** The Play screen shows how many days are left before a retake opens.
4. **None of these rewards can be bought, and none count towards theme sets.** Owning one means that's your result now, which is what makes it worth showing off.
5. **They are listed in the catalogue** under a new *Keepsakes* tab, each labelled with how to earn it (for example "Get INFJ in Four Letters"). The other results' rewards are visible, so the quizzes advertise themselves.

How it's built: `submitPersona` (`server/activities.ts`) refuses a retake within `PERSONA_RETAKE_DAYS` of `user.personaTakenAt[quizId]`. It pays pebbles only when the quiz has no earlier result on the card. Keepsakes are settled by `settleRewards`, which compares what `rewardChanges` says the player's results earn with what they own and uses `revokeKeepsakes` for the player's own data. `Game.connect` runs the same `settleRewards` at sign-in. The `persona.submit` handler in `server/game.ts` then runs `stripKeepsakes` on the player's apartment, live or saved, and broadcasts the new layout and look. The Play screen reads the retake rule from `shared/personality.ts` through the profile's `traitsTakenAt`.

---

## 2. System changes needed first

Furniture and finishes already fit the reward pipeline. Chest and leg clothing can build on the existing wardrobe slots. Hats need their own slot, renderer anchor and editor controls.

### 2a. Furniture (no new systems)
- Add furniture entries with `price: null`, `theme: 'keepsake'` and `source: { type: 'persona', id: quizId, outcome, label }`.
- Wall-mounted pieces use the existing wall grid. Table-top pieces use `small: true`.
- Review the featured pieces at normal play zoom from all four rotations. Match their visibility across outcomes and place tall models near back walls in showroom checks.

### 2b. Clothing
- **Slots.** Use the existing `top` and `bottom` slots for chest and legs, and add optional `hat`. Keep `neck`. Add `feet` for slippers and `outfit` for one-piece rewards such as pyjamas when those quizzes ship.
- **Data.** Extend `GARMENTS` in `shared/clothing.ts`. Each bundle supplies three garment IDs, each in one slot, with the same `quizId` and `outcome` in its availability data. Reuse garment recipes where they fit and add distinct geometry for details that need to read at normal play zoom.
- **Avatar look.** Add `hat?` to `AvatarLook`, validate ownership through the existing wardrobe and clear it when an equipped reward hat is revoked. Existing looks can leave the slot empty.
- **Renderer.** `AvatarModel.build()` attaches slot groups to the head, torso and feet so items animate with the body. Hats hide the hair cap and keep the fringe, so the face stays clear.
- **UI.** The avatar editor gets a *Wardrobe* row per slot, with locked items greyed out and showing how to earn them. A `?wardrobe` showroom mode, like `?showroom`, would make authoring easier.

### 2c. Materials for objects and clothes
Finishes already apply to individual placed objects and compatible garments. Add recipes and part roles as needed for the remaining rewards.

- **Part roles.** Use the existing `fabric`, `wood`, `metal`, `hard` and `glass` roles. Confirm each new finish has a compatible item where the treatment will be visible.
- **Data.** Add entries to `FINISH_LIST` in `shared/finishes.ts`. Reuse and extend the canvas recipes in `textures.ts`.
- **Ownership and application.** Use the existing finish ownership, compatible-part validation, swatches and undo. Extend fabric finish support to new wardrobe slots where it fits their garment designs.

---

## 3. The rewards

Build notes are rough part sketches in the style of `shared/catalogue.ts`. Sizes are floor tiles (W×D) or wall slots (slots × rows).

### Furniture

#### Four Letters (16 furniture pieces, implemented)
| Result | Reward | Kind | Build notes |
| --- | --- | --- | --- |
| ISTJ · Keeper of Lists | **Card-Index Cabinet** | 1×1, surface 0.9 | Honey box, 3×2 small drawers, brass label plates, round pulls |
| ISFJ · Quiet Host | **Tea Trolley** | 2×1, surface 0.8 | Two-tier frame on castors; teapot and stacked cups on the lower tier |
| INFJ · Lantern | **Paper Lantern Floor Lamp** | 1×1, light | Tall cylinder of ribbed paper (glow) on thin oak legs |
| INTJ · Planner in the Attic | **Drafting Table** | 2×1 | Tilted top with a blueprint sheet, angle-poise lamp clamped to the edge |
| ISTP · Tinkerer | **Tinkerer's Tool Station** | 2×1 | Low tool bench with oversized spanner, hammer and coiled cable |
| ISFP · Gentle Maker | **Pottery Wheel** | 1×1 | Low bench, spinning wheel head, half-thrown clay pot |
| INFP · Daydreamer | **Window-Seat Nook** | 2×1, seat 0.45 | Padded bench, heap of cushions, one with a crescent moon |
| INTP · Puzzler | **Half-Done Jigsaw Table** | 2×2, surface 0.45 | Low table; jigsaw texture with a missing-piece gap; loose pieces |
| ESTP · Spark | **Skateboard Rack** | Wall 2×2 | Two decks on brackets, coral and sky wheels |
| ESFP · Life of the Lobby | **Bulb Garland** | Wall 3×1, light | Swagged cord with soft warm bulbs (not neon) |
| ENFP · Kite | **Hanging Kite** | Wall 2×3 | Diamond kite in four pastel panels, bow-tied tail |
| ENTP · Debater | **Speaker's Stand** | 1×1 | Painted platform with a step, striped lectern and a small brass microphone |
| ESTJ · Building Manager | **Pigeonhole Post Rack** | Wall 2×2 | 3×3 cubbies with letters poking out, brass number plates |
| ESFJ · Welcome Mat | **Hall Bench & Shoe Rack** | 2×1, seat 0.45 | Bench over a slatted shelf of tiny shoes |
| ENFJ · Rallying Bell | **Bell Post** | 1×1 | Turned oak post holding a brass hand-bell |
| ENTJ · Captain of the Block | **Captain's Desk** | 2×1, surface 0.8 | Leather-topped walnut desk with a small globe |

#### Nine Points (9, implemented)

Each lamp fits a 1×1 floor tile. Give every type a distinct shade and base that read from all four sides.

| Type | Lamp | Build notes |
| --- | --- | --- |
| 1 · Straightener | **Pinstripe Pleat Lamp** | Cream pleated shade, charcoal edging, precise square base |
| 2 · Kettle-On | **Gingham Kitchen Lamp** | Red-check flared shade on a rounded enamel base |
| 3 · Go-Getter | **Gold-Thread Spotlight** | Angled butter-yellow shade with brass trim on a stepped plinth |
| 4 · Original | **Marbled Petal Lamp** | Uneven lilac and plum petals around a frosted bulb |
| 5 · Observer | **Blueprint Task Lamp** | Navy swivelling shade, white grid, articulated arm |
| 6 · Steady Friend | **Patchwork Lantern** | Box shade in sage, sky and butter on a broad oak frame |
| 7 · Adventurer | **Map Tripod Lamp** | Angular parchment shade with contour lines on a folding tripod |
| 8 · Protector | **Waxed Canvas Beacon** | Olive canvas shade wrapped in a protective metal cage |
| 9 · Calm Harbour | **Sea-Mist Dome Lamp** | Broad blue-grey velvet dome on a rounded pebble base |

#### Which Set Are You? (4): a signature piece per theme
| Result | Reward | Kind | Build notes |
| --- | --- | --- | --- |
| Cosy Cabin | **Rocking Chair** | 1×1, seat 0.45 | Pine spindles, curved runners; gentle rock when someone sits |
| Seaside | **Driftwood Hammock** | 2×1, seat 0.5 | Driftwood A-frames, striped sling |
| Greenhouse | **Glass Cloche Stand** | 1×1, light | Iron stand, glass dome (glow) over a tiny fern |
| Sunday Studio | **Arc Floor Lamp** | 2×1, light | Marble base, sweeping brass arc, mushroom shade |

#### Which Houseplant? (4)
| Result | Reward | Kind | Build notes |
| --- | --- | --- | --- |
| Fern | **Hanging Fern Basket** | Wall 1×2 | Brass bracket, woven basket, fronds tumbling down |
| Cactus | **Desert Terrarium** | Small (table-top) | Glass box, sand layers, two cacti, a pebble |
| Monstera | **Monstera in a Brass Urn** | 1×1 | Oversized leaves (about 1.6 tall), polished urn |
| Trailing Ivy | **Ivy Wall Shelf** | Wall 2×1 | Plank shelf; ivy cascading over the front edge |

#### What Kind of Guest? (5)
| Result | Reward | Kind | Build notes |
| --- | --- | --- | --- |
| Early Bird | **Coat Stand** | 1×1 | Bentwood stand, one scarf, one hat |
| Bringer of Snacks | **Snack Board** | Small (table-top) | Wooden board, cheese wedges, grapes, crackers |
| Corner Philosopher | **Reading Nook Chair** | 1×1, seat 0.45, light | Wingback chair with a tiny lamp clipped to one wing |
| Dancefloor Starter | **Pastel Jukebox** | 1×1, light | Rounded cabinet, glowing arch, chrome grille |
| Last to Leave | **Dish Rack & Teacups** | Small (table-top) | Wire rack holding drying cups and a teapot |

### Four Letters clothing (48 garments, implemented)

Each row pairs with the furniture for that type. Reuse its colours and shapes so the pieces still evoke the result when mixed with other clothes.

| Type | Chest | Hat | Legs |
| --- | --- | --- | --- |
| ISTJ | Honey corduroy organiser's jacket with brass tabs | Square tan cap with a label-plate buckle | Charcoal box-pleat trousers |
| ISFJ | Cream tea-service cardigan with stacked-cup buttons | Sage baker's cap with a teapot-shaped tab | Sage checked trousers |
| INFJ | Amber ribbed lantern jumper | Soft cream lantern-panel cap | Warm oak trousers with amber cuffs |
| INTJ | Navy drafting jacket with blueprint lines | Navy engineer's cap with a chalk-white seam | Graphite trousers with ruler-stripe seams |
| ISTP | Rust work jacket with oversized tool pockets | Ochre workshop cap with a spanner pin | Charcoal reinforced work trousers |
| ISFP | Clay-red potter's smock with a slip-glaze hem | Lilac beret with a clay spiral | Wide clay-stained linen trousers |
| INFP | Dusky-blue crescent cardigan | Plum moon-shaped sleep cap | Soft lilac gathered trousers |
| INTP | Teal puzzle-panel jumper with interlocking blocks | Offset-panel puzzle cap | Navy trousers with interlocking knee patches |
| ESTP | Coral and sky skate jacket with wheel patches | Two-tone skate cap with a wheel badge | Loose asphalt skate shorts |
| ESFP | Plum party jacket with warm bulb-shaped trim | Garland headband with chunky amber beads | Shimmering rose flares |
| ENFP | Four-panel kite windbreaker | Diamond-panel cap with a bow tab | Sky trousers with bright ribbon stripes |
| ENTP | Tomato striped speaker's vest | Tilted stripe porkpie hat | Dark trousers with tomato turn-ups |
| ESTJ | Postkeeper's jacket with brass pocket labels | Structured ochre post cap | Navy pressed trousers with contrast piping |
| ESFJ | Warm rose host's cardigan with a scalloped hem | Soft rose cloche with a welcome-bow band | Cream trousers with slatted stripe cuffs |
| ENFJ | Honey rally jacket with bell-shaped toggles | Brass-bell cloche | Walnut trousers with honey side stripes |
| ENTJ | Walnut captain's coat with brass shoulders | Structured navy captain's cap | Deep navy tailored trousers with a gold seam |

### Star Sign (12 furniture pieces and 36 garments, implemented)

Use the sign's symbol in the furniture and clothing silhouettes. A constellation patch is a close-up detail.

| Sign | Furniture | Chest | Hat | Legs |
| --- | --- | --- | --- | --- |
| Aries | **Ram-Horn Reading Chair** (1×1), curled arms | Rust shearling jacket | Ram-horn earmuffs | Ember trousers with cream knee panels |
| Taurus | **Daisy Velvet Loveseat** (2×1), rounded bull-horn armrests | Moss velvet cardigan with daisy buttons | Daisy-trim bull-horn cap | Moss corduroy trousers |
| Gemini | **Twin Side Table** (2×1), paired coral and lilac tops | Two-tone split jumper | Reversible-look two-panel cap | Coral and lilac split-leg trousers |
| Cancer | **Crab-Shell Seat** (1×1), scalloped back and claw arms | Shell-pocket sailor jacket | Shell-brim bucket hat | Pearl wide-leg trousers with claw tabs |
| Leo | **Sun-Mane Settee** (2×1), fan-shaped orange back | Golden sunburst jacket | Sun-mane bobble hat | Amber flares with ray-shaped cuffs |
| Virgo | **Wheat-Sheaf Cabinet** (1×1), carved stalk pulls | Wheat-sprig blouse | Straw hat with a wheat band | Oat pleated trousers |
| Libra | **Balance-Scale Sideboard** (2×1), paired brass trays | Plum capelet top with a bold scales motif | Plum cap with twin brass discs | Symmetric plum-and-cream pleated trousers |
| Scorpio | **Scorpion-Tail Floor Lamp** (1×1), curled navy stem | Midnight tail-print coat | Navy cap with a curled tail crest | Navy trousers with segmented violet cuffs |
| Sagittarius | **Archer's Bow Bookstand** (1×1), bow-shaped frame | Chestnut field jacket with a diagonal quiver seam | Feathered archer's cap | Chestnut riding trousers with arrow panels |
| Capricorn | **Mountain-Step Shelf** (2×1), stepped peaks and curled ends | Slate mountain-knit jumper | Mountain beanie with small goat horns | Slate hiking trousers with snowline cuffs |
| Aquarius | **Water-Bearer's Fountain** (1×1), tipped jug above a low basin | Jug-blue wave-yoke jacket | Spouted jug-shaped cap | Scalloped wave-hem skirt |
| Pisces | **Twin-Fish Accent Table** (1×1), paired curved supports | Scale-print raincoat | Two-fin rain hat | Sea-green trousers with fin cuffs |

### Other clothing

#### Which Season? (4)

Each result also gives an umbrella: the Blossom Umbrella, Sunshade, Russet Leaf and Snowfall (`shared/umbrellas.ts`). These sit in the umbrella slot and follow the same retake rules.

| Result | Reward | Slot |
| --- | --- | --- |
| Spring | **Blossom Sun Hat**: wide straw brim, pink flowers | hat |
| Summer | **Seersucker Shorts**: blue and white | bottom |
| Autumn | **Leaf-Knit Scarf**: rust and mustard, long tails that swing when walking | neck |
| Winter | **Pompom Bobble Hat & Mittens**: one item, both pieces | hat |

#### Four Humours (4)
| Result | Reward | Slot |
| --- | --- | --- |
| Sanguine | **Rosy Neckerchief**: red polka dot | neck |
| Choleric | **Flame-Yellow Bomber Jacket** | top |
| Melancholic | **Poet's Polo-Neck**: charcoal, with a quill brooch | top |
| Phlegmatic | **Moss Fleece Slippers** | feet |

#### Lark or Owl (3)
| Result | Reward | Slot |
| --- | --- | --- |
| Lark | **Sunrise Knit Tank**: peach-to-butter stripes | top |
| Hummingbird | **Iridescent Feather Clip** | hat (hair accessory) |
| Owl | **Star-Print Pyjamas**: navy with a nightcap tassel | outfit |

#### Social Battery (3)
| Result | Reward | Slot |
| --- | --- | --- |
| Introvert | **Cosy Headphones**: chunky cans with a small moon on each side | hat |
| Ambivert | **Reversible Jacket**: wearer flips between quiet sage and bright coral in the wardrobe | top |
| Extrovert | **"Hello!" Sash**: name-badge sash with a rosette | neck |

### Materials (finishes)

Each finish lists the part roles it fits. *Fabric* finishes also work on clothes.

#### Work Compass (6, implemented)
| Result | Finish | Roles | Look |
| --- | --- | --- | --- |
| Realistic · Maker | **Tool-Chest Enamel** | hard, metal | Tomato-red gloss with cream edge bands |
| Investigative · Investigator | **Telescope Brass** | metal | Brushed brass with dark concentric rings |
| Artistic · Creator | **Painter's Canvas** | fabric | Cream canvas with broad coral, sky and ochre brush marks |
| Social · Helper | **Chalkboard Slate** | wood, hard | Matte green with a loose chalk-doodle border |
| Enterprising · Persuader | **Market Awning** | fabric | Wide cherry and butter stripes |
| Conventional · Organiser | **Rolltop Walnut** | wood | Even dark walnut with narrow parallel slats |

#### The Big Five (5)
| Trait | Finish | Roles | Look |
| --- | --- | --- | --- |
| Openness | **Shell Inlay** | wood, hard | Pale wood with iridescent mother-of-pearl flecks |
| Conscientiousness | **Polished Walnut** | wood | Deep, even grain, gloss |
| Extraversion | **Confetti Terrazzo** | hard | Cream with bright pastel chips |
| Agreeableness | **Brushed Cotton** | fabric | Warm blush, soft nap |
| Sensitivity | **Rain-on-Glass Glaze** | glass, hard | Frosted glaze with droplet speckles |

#### Conflict Style (5)
| Result | Finish | Roles | Look |
| --- | --- | --- | --- |
| Advocate | **Bold Bandstripe** | fabric | Wide tomato and cream stripes |
| Bridge-builder | **Woven Rattan** | wood, fabric | Honey basket weave |
| Fair Splitter | **Dip-Dye** | fabric, hard | Half one colour, half another, soft blend line |
| Cooler-offer | **Cloud Fleece** | fabric | Cream fluffy pile |
| Peacekeeper | **Olive Branch Print** | fabric | Sage sprigs on cream |

#### Your Element (4)
| Element | Finish | Roles | Look |
| --- | --- | --- | --- |
| Earth | **Raku Glaze** | hard | Clay with a smoky crackle glaze |
| Water | **Ripple Glass** | glass | Sea-blue glass with a wavy refraction texture |
| Air | **Feather Voile** | fabric | Pale sheer fabric, faint feather print |
| Fire | **Ember Lacquer** | wood, metal | Deep red-orange gloss |

#### Four Styles (4)
| Result | Finish | Roles | Look |
| --- | --- | --- | --- |
| Direct | **Brushed Steel** | metal | Cool grey with fine linear brushing |
| Inspiring | **Sunburst Print** | fabric | Butter rays on coral |
| Steady | **Oak Heartwood** | wood | Warm mid-oak, straight grain |
| Careful | **Graph Paper** | fabric, hard | Cream with a faint blue grid |

#### Market Day (3)
| Result | Finish | Roles | Look |
| --- | --- | --- | --- |
| Long-Table Host | **Cherry Picnic Check** | fabric | Broad cherry and cream tablecloth checks |
| Stall Maker | **Stallboard Pine** | wood | Pale pine planks with darker hinge marks |
| Early Scout | **Lane Map Print** | fabric, hard | Sky-blue street lines and coral route marks |

#### Whose Rules? (4, implemented)
| Result | Finish | Roles | Look |
| --- | --- | --- | --- |
| Dealmaker | **Ledger Ruling** | fabric, hard | Cream ledger paper with a red ruled grid |
| Team Player | **Club Colours** | fabric | Navy and gold club stripes |
| Author | **Marbled Endpaper** | fabric, hard | Cream and slate-blue marbling, like a book's endpaper |
| Bridge | **Crosscurrent Weave** | fabric, wood | Teal and amber threads crossing in a basket weave |

---

## 4. Build order and verification

1. **Done:** add the hat slot and implement all 16 Four Letters bundles. The reward popup lists the garments and the wardrobe equips them independently. The INFJ and ISTJ furniture IDs are preserved.
2. **Built:** all 12 Star Sign bundles. The showroom supports all four views and wearing one piece at a time.
3. **Built:** the nine Nine Points floor lamps and six Work Compass finishes. Every result grants its reward, including at sign-in for saved results. A changed Work Compass result removes the previous finish from furniture and clothes.
4. **Built:** the remaining 13 furniture pieces, 13 garments and 20 finishes. Footwear and outfits are optional wardrobe slots. Outfits cover the top, bottom and hat while preserving those selections for when the outfit comes off.

Every result is checked for the planned number of rewards and idempotent settlement. The wardrobe checks cover independent equipping, slot fallback and the Reversible Jacket. The existing tests cover weekly retakes, first-take pebbles, sign-in with a legacy save, apartment clean-up and finish compatibility.

---

## 5. Decisions for you

1. **Retake rule (decided):** pebbles on the first take only. The keepsake follows your latest result, and the old one is taken back. Retakes are weekly. See section 1.
2. **Finish scope (decided):** per placed item, so two sofas can differ. Built as `finish` on each placed item.
3. **Clothing colours:** give featured bundles a signature palette. Allow tinting on large fabric areas where the outfit's identifying colours and shapes still read at normal play zoom.
4. **Trading or gifting** keepsakes between players. Out of scope here, but if it's wanted later, rule 4 (owning one proves the result) stops being true.
