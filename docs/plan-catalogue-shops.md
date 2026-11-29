# Catalogue and shops across the region

Keep the catalogue available from anywhere for browsing and finding stock. Move purchases to physical shops. Each retail item has one shop at launch, and visitors can buy there regardless of where they live. Shops display a few pieces from their stock and offer the full list at the counter.

## Shop roster and launch stock

| Settlement and shop | Location and display | Stock by catalogue ID |
| --- | --- | --- |
| **Dunbar · Hearth Bakery** | Put the kitchen fittings order book by the existing bakery counter. | kitchen-unit, checker-lino |
| **Dunbar · Finch Books** | Show shelving and prints in the existing reading room. | log-bookcase, cube-shelf, botanical-print |
| **Dunbar · Wild Stem** | Use the florist for plants and garden furniture. | potted-fern, monstera, succulent, box-bush, holly-bush, hydrangea, wicker-chair, potting-bench, grass-mat, fern-paper |
| **Dunbar · Clay & Kiln** | Sell pottery and tile samples in the showroom in front of the workshop. | tulip-vase, terrazzo-plinth, terracotta-tile |
| **Dunbar · Market Clock** | Show lamps in the clockhouse’s front room, with the gear bench in view. | brass-lantern, globe-lamp, wall-sconce |
| **Upper Jhana · Post Office & Home Stores** | Add a homewares counter and sample rack to the existing post office. | plaid-armchair, quilted-bed, knit-rug, tartan-paper, sandstone-tile, sage-limewash |
| **Gwern · Bridge Stores** | Show everyday timber furniture beside the provisions counter. | log-stool, stump-table, spindle-chair |
| **Gwern · Gwern Mill** | Add a materials counter in the mill’s front room. | log-wall, driftwood-boards |
| **Port Schelling · Sunday Studio** | Add a furniture showroom on a short market street off the quay. | pill-sofa, oval-table, squiggle-rug, abstract-print |
| **Port Schelling · Quay Fittings** | Add a bathroom showroom on the same market street. | bath-tub, bath-toilet, bath-basin |
| **Port Schelling · Harbour Pets** | Add a pet shop on the market street with a small rabbit display pen. | clover-rabbit |
| **Stoa-on-Sea · Sea Glass & Chandlery** | Add a shop for Seaside furniture and finishes on a painted promenade. | deckchair, driftwood-bench, hut-dresser, shell-lamp, rope-rug, sandcastle, lifebuoy, hut-stripes, seafoam-check |
| **Stoa-on-Sea · Promenade Outfitters** | Add a second promenade shop for seasonal pieces and umbrellas. | rain-chain, snow-globe, balcony-parasol, sun-catcher, puddle-jumper, paper-parasol, starry-night |

The inns, chapel, cottages and Lantern House continue as places to visit. Farm residents use the region’s shop and travel links. Quiz rewards, game prizes, collection bonuses, Pixel Paint supplies and building fixtures keep their existing acquisition paths. The two free starter materials stay available through the starter defaults. The clockhouse stocks lighting, and the Long-case Clock stays the Cosy Cabin collection reward.

## From browsing to buying

Each retail card keeps its preview and price and adds **Sold at** with the shop and settlement name. Its **Visit shop** button takes the player to the shopping street and highlights the correct frontage. A named button uses the usual walk-through from the street. Inside, open the stock from the counter or the room’s **Shop** button. The item selected in the catalogue is highlighted when the stock panel opens.

Add the city market street and Stoa promenade to their settlement maps and **Where to?** lists. Each street is one map destination, with individual shop doors. Give each new street its own building mix and backdrop. Reuse the existing street-to-interior links so players return to the right storefront.

The shop panel uses the same item cards, filtered to that shop’s stock, with purchase controls and the player’s pebble balance. The existing economy puts furniture and pets in inventory, unlocks materials and adds purchased garments to the wardrobe. Shops open whenever their rooms can be visited. Seasonal products keep their existing availability and display when they will return.

## Implementation order

1. **Define stock in one place.** Add a shared shop table with a stable shop ID, interior room ID, counter fixture and stock entries keyed by purchase kind and catalogue ID. Derive both the item-to-shop lookup and the shop panels from that table. Use the catalogue and existing economy for prices and eligibility. Preserve saved item IDs, set membership and reward sources.
2. **Prove the flow in Dunbar.** Use the existing Willow Lane rooms to wire the catalogue directions, counter interactions, store panel and purchase feedback. Extend the purchase request with a shop ID. The server resolves the player’s current room, checks that it is the named shop’s interior and that the item is stocked there, then delegates to the existing purchase function for season, ownership and balance checks. Close the panel when leaving, and reject a stale purchase request without charging the player.
3. **Fit out the region.** Add the Upper Jhana and Gwern counters. Build the Port Schelling market street and Stoa promenade with permanent storefront IDs, furnished interiors and paired doors. Use the public room registry for street layouts and entrances. Leave room to reach the counter and inspect each shop from all four camera angles.
4. **Switch purchasing over together.** Once the stock coverage and routes pass, enable the in-room purchase check and replace global catalogue Buy buttons with Visit shop in the same release. The catalogue remains where players browse themes, track sets and see how keepsakes are earned.

## Acceptance checks

- Every retail furniture piece, paid material, pet and shop garment maps to exactly one shop. Derive eligibility from the current definitions and reject missing stock, duplicate listings, unknown IDs and rewards in stock.
- Shops are reachable in Port Schelling, Dunbar, Stoa-on-Sea, Upper Jhana and Gwern. Each shop door brings the player back to the right frontage.
- Test the full trip from home with mouse, touch and keyboard. Check the selected item highlight, a repeat furniture purchase, an already-owned material and a seasonal item in and out of season.
- Requests from outside the shop, from the wrong shop or after leaving spend nothing. Existing saves keep inventories, wardrobes and collection records.
