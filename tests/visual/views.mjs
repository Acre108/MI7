// The views `npm run visual` renders and compares with their approved copies in baseline/.
// Each is a showroom address (without `?showroom&still`, which the script adds). Keep the list
// short: every view takes the software renderer about half a minute. Add one when a new kind of
// place or renderer path goes in, and turn it through the sides that matter.
//
// Names are file names: keep them stable, or the old baseline is orphaned.

/** @type {{ name: string, query: string, note?: string }[]} */
export const VIEWS = [
  // Pebble Court's block (the block map): a street balcony from all four sides, and at night.
  { name: 'city-balcony-0', query: 'house=balcony' },
  { name: 'city-balcony-1', query: 'house=balcony&turn=1' },
  { name: 'city-balcony-2', query: 'house=balcony&turn=2' },
  { name: 'city-balcony-3', query: 'house=balcony&turn=3' },
  { name: 'city-balcony-night', query: 'house=balcony&time=21:30' },
  // A back balcony over the real Court, and a Port Schelling balcony on the same map.
  { name: 'city-back-balcony', query: 'house=balcony&side=back&building=2&bay=1' },
  { name: 'port-balcony-0', query: 'house=balcony&place=marrowgate' },
  { name: 'port-balcony-1', query: 'house=balcony&place=marrowgate&turn=1' },
  // The shared places.
  { name: 'court-0', query: 'house=court' },
  { name: 'court-2', query: 'house=court&turn=2' },
  { name: 'rooftop', query: 'house=rooftop&building=2' },
  // Dunbar's town map: a balcony and a garden filling its plot, and Willow Lane in the town.
  { name: 'dunbar-balcony', query: 'house=balcony&place=fernhollow' },
  { name: 'dunbar-garden', query: 'house=garden-plot-townhouse&place=fernhollow' },
  { name: 'willow-lane', query: 'house=willow-lane' },
  // A place still drawn from its row (the seafront), with neighbours living either side.
  { name: 'row-balcony', query: 'house=balcony&place=saltmere&neighbours' },
  // Indoors: the starter flat and the Lantern House, whose walls drop by side.
  { name: 'starter-flat', query: 'house=starter' },
  { name: 'lantern-house-1', query: 'house=lantern-house&turn=1' },
  // The table games' keepsakes, the Chess Set among them, from two sides (all four checked by hand).
  { name: 'board-keepsakes-0', query: 'items=chess-set,go-board,reversi-board&zoom=2.2' },
  { name: 'board-keepsakes-1', query: 'items=chess-set,go-board,reversi-board&zoom=2.2&turn=1' },
];
