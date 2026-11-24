// The block's weather: a pure function of the clock and a seed (shared/weather.ts).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coveredTiles } from '../shared/placement';
import { courtLayout, SHAPES } from '../shared/rooms';
import {
  blendFx, groundAt, kindForSlot, RAMP_MS, seasonAt, SEASON_ODDS, SLOT_MS, WEATHER_EDGES, WEATHER_KINDS,
  weatherIntensity, weatherMix, weatherSlotAt, type WeatherKind,
} from '../shared/weather';

const WX = { seed: 'test-sky' };
const JAN_1 = Date.UTC(2026, 0, 1);
const START = JAN_1 / SLOT_MS;
const EPOCH = 4 * 72; // slots per chain restart

test('weather is deterministic even after its cache is evicted, and seeds give different skies', () => {
  const week = (seed: string) => Array.from({ length: 7 * 72 }, (_, i) => kindForSlot(START + i, { seed }));
  const first = week('test-sky');
  // Walk far enough through other epochs and skies to push the first week out of the cache.
  for (let e = 1; e <= 12; e++) kindForSlot(START + e * EPOCH * 10, { seed: `other-${e}` });
  assert.deepEqual(week('test-sky'), first, 'the same moment gives the same weather after the cache moves on');
  const other = week('another-sky');
  const same = first.filter((k, i) => k === other[i]).length;
  assert.ok(same < first.length * 0.9, `seeds should differ (${same}/${first.length} slots matched)`);
});

test('weather only changes along the transition graph, and never snows outside winter', () => {
  const edges = new Set(WEATHER_EDGES.flatMap(([a, b]) => [`${a}>${b}`, `${b}>${a}`]));
  for (let s = START + 1; s < START + 365 * 72; s++) {
    const prev = kindForSlot(s - 1, WX), k = kindForSlot(s, WX);
    if (k === 'snow') assert.equal(seasonAt(s * SLOT_MS), 'winter', `snow at slot ${s}`);
    // The chain restarts every 4 days, and a season change can end snow abruptly.
    if (prev === k || s % EPOCH === 0 || SEASON_ODDS[seasonAt(s * SLOT_MS)][prev] === 0) continue;
    assert.ok(edges.has(`${prev}>${k}`), `${prev} jumped straight to ${k} at slot ${s}`);
  }
  assert.equal(seasonAt(Date.UTC(2026, 0, 10), 'south'), 'summer', 'the southern hemisphere flips the seasons');
});

test('a year of weather matches each season\'s odds', () => {
  // Weather is streaky, so one sky's year wanders a few points either way. Pool four
  // skies to check the chain itself has no bias.
  const counts: Record<string, Record<WeatherKind, number>> = {};
  for (const seed of ['sky-a', 'sky-b', 'sky-c', 'sky-d']) for (let s = START; s < START + 365 * 72; s++) {
    const season = seasonAt(s * SLOT_MS);
    counts[season] ??= Object.fromEntries(WEATHER_KINDS.map((k) => [k, 0])) as Record<WeatherKind, number>;
    counts[season][kindForSlot(s, { seed })]++;
  }
  for (const [season, c] of Object.entries(counts)) {
    const total = WEATHER_KINDS.reduce((n, k) => n + c[k], 0);
    for (const k of WEATHER_KINDS) {
      const got = (100 * c[k]) / total, want = SEASON_ODDS[season as keyof typeof SEASON_ODDS][k];
      assert.ok(Math.abs(got - want) <= 3, `${season} ${k}: ${got.toFixed(1)}% vs ${want}%`);
    }
  }
});

test('weather blends smoothly across slot boundaries', () => {
  let s = START + 1;
  while (kindForSlot(s, WX) === kindForSlot(s - 1, WX)) s++; // a slot where the weather changes
  const edge = s * SLOT_MS;
  const before = weatherMix(weatherSlotAt(edge - 1, WX), edge - 1);
  const at = weatherMix(weatherSlotAt(edge, WX), edge);
  assert.deepEqual(blendFx(before), blendFx(at), 'no jump at the boundary');
  const w = weatherSlotAt(edge, WX);
  assert.equal(weatherIntensity(w, edge), 0, 'the new weather starts faded out');
  assert.equal(weatherIntensity(w, edge + RAMP_MS), 1, 'and is fully in after the ramp');
});

test('the ground soaks in the rain and dries out afterwards', () => {
  let s = START;
  while (!(kindForSlot(s, WX) === 'rain' && kindForSlot(s + 1, WX) === 'rain')) s++;
  const wet = groundAt((s + 1) * SLOT_MS + 5 * 60_000, WX);
  assert.ok(wet.wet > 0.9, `soaked after a long rain (${wet.wet})`);
  let d = START;
  while (![0, 1, 2].every((i) => kindForSlot(d + i, WX) === 'clear')) d++;
  assert.equal(groundAt((d + 2) * SLOT_MS + 60_000, WX).wet, 0, 'dry after 40 minutes of sun');
});

test('canopies and eaves keep the rain off', () => {
  const court = SHAPES.court;
  const layout = courtLayout();
  const covered = coveredTiles(court, layout);
  assert.ok(covered.has('5,0') && covered.has('0,9'), 'the first row along each facade is under the eaves');
  // The parasol at (8, 8) covers 3×3 around it; the bandstand covers its own 3×3.
  for (const t of ['7,7', '8,8', '9,9', '3,7', '5,9']) assert.ok(covered.has(t), `${t} is sheltered`);
  assert.ok(!covered.has('10,5') && !covered.has('6,12'), 'open lawn gets rained on');
  assert.equal(coveredTiles(court, { ...layout, items: [] }).has('8,8'), false, 'no parasol, no shelter');
});
