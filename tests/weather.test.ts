// The block's weather: a pure function of the clock and a seed (shared/weather.ts).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coveredTiles } from '../shared/placement';
import { courtLayout, SHAPES } from '../shared/rooms';
import {
  blendFx, groundAt, kindForSlot, RAMP_MS, seasonAt, SEASON_ODDS, SLOT_MS, SOAK, stepSoak, umbrellaWeather, WEATHER_EDGES, WEATHER_FX, WEATHER_KINDS, windAloft,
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

test('the weather state carries the season in the server\'s hemisphere', () => {
  const jan = Date.UTC(2026, 0, 15);
  assert.equal(weatherSlotAt(jan, WX).season, 'winter');
  assert.equal(weatherSlotAt(jan, { ...WX, hemisphere: 'south' }).season, 'summer');
  // A slot never straddles a month change, so the season can't change mid-slot.
  const lastSlotOfFeb = Date.UTC(2026, 2, 1) - 1;
  assert.equal(weatherSlotAt(lastSlotOfFeb, WX).season, seasonAt(weatherSlotAt(lastSlotOfFeb, WX).since));
});

test('umbrellas go up in rain and snow, and only rain soaks people', () => {
  for (const k of WEATHER_KINDS) {
    const fx = WEATHER_FX[k];
    assert.equal(umbrellaWeather(fx), fx.rain > 0 || fx.snow > 0, `${k}: umbrella weather`);
  }
  const storm = blendFx({ storm: 1 }), snow = blendFx({ snow: 1 });
  const soakFor = (seconds: number, fx = storm, exposed = true, umbrella = 0, from = 0) => {
    let s = from;
    for (let t = 0; t < seconds; t += 0.1) s = stepSoak(s, fx, exposed, umbrella, 0.1);
    return s;
  };
  // Out in a storm with no umbrella: soaked through in about 1 / SOAK.rate seconds.
  assert.ok(soakFor(0.5 / SOAK.rate) > 0.4 && soakFor(0.5 / SOAK.rate) < 0.6, 'half soaked halfway');
  assert.equal(soakFor(1.2 / SOAK.rate), 1, 'soaked through');
  // An umbrella keeps it to splashed legs, however long the rain lasts.
  const underUmbrella = soakFor(10 / SOAK.rate, storm, true, 1);
  assert.ok(Math.abs(underUmbrella - SOAK.underUmbrella) < 0.02, `damp, not soaked, under an umbrella (${underUmbrella})`);
  // Shelter, snow and indoors all dry people off.
  assert.ok(soakFor(10, storm, false, 0, 1) < 1, 'drying under cover');
  assert.ok(soakFor(10, snow, true, 0, 1) < 1, 'snow does not soak');
  assert.equal(soakFor(1.2 / SOAK.dry, storm, false, 0, 1), 0, 'dry again in about a minute');
  // Opening an umbrella when already soaked lets them dry down to damp.
  const dried = soakFor(2 / SOAK.dry, storm, true, 1, 1);
  assert.ok(Math.abs(dried - SOAK.underUmbrella) < 0.02, `dries to damp under an umbrella (${dried})`);
});

test('up high it is windier, never past full strength, and the Court is unchanged', () => {
  for (const k of WEATHER_KINDS) {
    const base = blendFx({ [k]: 1 });
    assert.deepEqual(windAloft({ ...base }, 1), base, `${k}: the Court's wind is the forecast's`);
    const high = windAloft({ ...base }, 1.6);
    assert.ok(high.wind >= base.wind && high.wind <= 1, `${k}: windier, up to full strength`);
    assert.ok(high.leaves >= base.leaves && high.leaves <= 1, `${k}: as many leaves or more`);
    assert.deepEqual([high.rain, high.snow, high.cloud], [base.rain, base.snow, base.cloud], `${k}: only the wind changes`);
  }
  assert.ok(windAloft(blendFx({ cloudy: 1 }), 1.6).leaves > 0, 'a breezy roof blows a few leaves about');
});

// ---------------------------------------------------------------- real seasons

test('seasons follow the real calendar, flip for the south, and blend across each change', async () => {
  const { SEASON_BLEND_DAYS, SEASON_LOOK, SEASONS, seasonLookAt, seasonMix } = await import('../shared/seasons');
  const DAY = 24 * 60 * 60 * 1000;
  // Meteorological seasons: winter Dec–Feb, spring Mar–May, summer Jun–Aug, autumn Sep–Nov.
  const months = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
  months.forEach((s, m) => {
    const mid = Date.UTC(2026, m, 15);
    assert.equal(seasonAt(mid), s, `month ${m + 1} is ${s}`);
    assert.deepEqual(seasonMix(mid), { [s]: 1 }, `mid-${s} shows only ${s}`);
    assert.equal(weatherSlotAt(mid, WX).season, s, 'the weather state carries the real season');
    assert.equal(seasonAt(mid, 'south'), months[(m + 6) % 12], 'the southern hemisphere is six months on');
  });
  // Across a change the weights always sum to 1 and move without jumps.
  for (const change of [Date.UTC(2026, 2, 1), Date.UTC(2026, 5, 1), Date.UTC(2026, 8, 1), Date.UTC(2026, 11, 1)]) {
    let prev: Record<string, number> | null = null;
    for (let t = change - (SEASON_BLEND_DAYS + 1) * DAY; t <= change + (SEASON_BLEND_DAYS + 1) * DAY; t += 6 * 60 * 60 * 1000) {
      const mix = seasonMix(t) as Record<string, number>;
      assert.ok(Math.abs(Object.values(mix).reduce((a, b) => a + b, 0) - 1) < 1e-9, 'weights sum to 1');
      if (prev) for (const s of new Set([...Object.keys(mix), ...Object.keys(prev)])) {
        assert.ok(Math.abs((mix[s] ?? 0) - (prev[s] ?? 0)) < 0.03, `${s} changes gradually around ${new Date(change).toISOString().slice(0, 10)}`);
      }
      prev = mix;
    }
    const before = seasonAt(change - DAY), after = seasonAt(change);
    assert.equal((seasonMix(change - 1) as Record<string, number>)[after] > 0.49, true, 'half way on the day itself');
    assert.ok(((seasonMix(change - 1) as Record<string, number>)[before] ?? 0) > 0.49);
  }
  // The look: trees turn and go bare in autumn and winter, petals drift in spring, nothing in winter.
  for (const cold of ['autumn', 'winter'] as const) for (const warm of ['spring', 'summer'] as const) {
    assert.ok(SEASON_LOOK[cold].deciduous.amount > SEASON_LOOK[warm].deciduous.amount, `${cold} changes the trees more than ${warm}`);
  }
  assert.ok(SEASONS.every((s) => SEASON_LOOK[s].deciduous.amount >= SEASON_LOOK[s].evergreen.amount), 'evergreens change less than trees that drop their leaves');
  assert.ok(SEASON_LOOK.spring.drift.amount > 0 && SEASON_LOOK.autumn.drift.amount > SEASON_LOOK.spring.drift.amount, 'petals in spring, more leaves in autumn');
  assert.equal(SEASON_LOOK.winter.drift.amount, 0, 'nothing drifts in winter');
  // Mid-season the look is exactly that season's; blended looks lie between.
  assert.deepEqual(seasonLookAt(Date.UTC(2026, 9, 15)).deciduous, SEASON_LOOK.autumn.deciduous);
  const edge = seasonLookAt(Date.UTC(2026, 10, 30));
  const [lo, hi] = [SEASON_LOOK.autumn.deciduous.amount, SEASON_LOOK.winter.deciduous.amount].sort((a, b) => a - b);
  assert.ok(edge.deciduous.amount > lo && edge.deciduous.amount < hi, 'late November is between autumn and winter');
});

// ---------------------------------------------------------------- air doodads

test('air doodads follow the seasons, the time of day and the weather', async () => {
  const { AIR_DOODADS, AIR_KINDS, airPresence } = await import('../shared/airDoodads');
  const { SEASONS, seasonMix } = await import('../shared/seasons');
  const NOON = 1, MIDNIGHT = 0, DRY = { rain: 0, snow: 0 }, RAIN = { rain: 1, snow: 0 }, SNOWY = { rain: 0, snow: 1 };
  for (const kind of AIR_KINDS) {
    const def = AIR_DOODADS[kind];
    for (const s of SEASONS) assert.ok(def.seasons[s] >= 0 && def.seasons[s] <= 1, `${kind}: ${s} is a share`);
    assert.ok(def.flight === 'cross' ? def.height > 2 : def.height > 0.2 && def.height < 1.5, `${kind}: flies at a sensible height`);
    // Day flyers are out at noon and not at midnight; night flyers the other way round.
    const best = SEASONS.reduce((a, b) => (def.seasons[b] > def.seasons[a] ? b : a));
    const when = def.hours === 'day' ? NOON : MIDNIGHT;
    const noon = airPresence(kind, { [best]: 1 }, NOON, DRY), night = airPresence(kind, { [best]: 1 }, MIDNIGHT, DRY);
    assert.ok(def.hours === 'day' ? noon > 0.5 && night === 0 : night > 0.5 && noon === 0, `${kind} keeps ${def.hours} hours`);
    // Rain keeps everything in; snow keeps all but the hardy in.
    assert.equal(airPresence(kind, { [best]: 1 }, when, RAIN), 0, `${kind} shelters from the rain`);
    const inSnow = airPresence(kind, { [best]: 1 }, when, SNOWY);
    assert.ok(def.hardy ? inSnow > 0.5 : inSnow === 0, `${kind} ${def.hardy ? 'braves' : 'hides from'} the snow`);
  }
  // Insects are gone in winter; only hardy birds are about, and they are.
  for (const kind of AIR_KINDS) if (!AIR_DOODADS[kind].hardy) assert.equal(AIR_DOODADS[kind].seasons.winter, 0, `no ${kind}s in winter`);
  const winterDay = AIR_KINDS.filter((k) => airPresence(k, { winter: 1 }, NOON, SNOWY) > 0.5);
  assert.ok(winterDay.length > 0 && winterDay.every((k) => AIR_DOODADS[k].hardy), `winter has wildlife, all of it hardy (${winterDay.join(', ')})`);
  assert.ok(AIR_DOODADS.firefly.seasons.summer > AIR_DOODADS.firefly.seasons.spring);
  // Something is about by day and by night in summer; something lives over water; something crosses the sky.
  assert.ok(AIR_KINDS.some((k) => AIR_DOODADS[k].hours === 'day' && AIR_DOODADS[k].seasons.summer > 0.5));
  assert.ok(AIR_KINDS.some((k) => AIR_DOODADS[k].hours === 'night' && AIR_DOODADS[k].seasons.summer > 0.5));
  assert.ok(AIR_KINDS.some((k) => AIR_DOODADS[k].habitat === 'water'), 'something lives over the ponds');
  assert.ok(AIR_KINDS.every((k) => (AIR_DOODADS[k].habitat === 'sky') === (AIR_DOODADS[k].flight === 'cross')), 'sky kinds cross; the rest loop');
  // Late November: autumn turning to winter, so butterflies are rare and robins common.
  const lateNov = seasonMix(Date.UTC(2026, 10, 27));
  assert.ok(airPresence('butterfly', lateNov, NOON, DRY) < airPresence('butterfly', { summer: 1 }, NOON, DRY) / 2);
  assert.ok(airPresence('robin', lateNov, NOON, DRY) > airPresence('robin', { summer: 1 }, NOON, DRY));
});

// ---------------------------------------------------------------- cold, frost and ice

test('frost and ice: clear winter nights freeze, sun and rain thaw, summer never freezes', async () => {
  const { coldness, FREEZE, NO_GROUND, SEASON_CHILL, seasonChill, stepGround } = await import('../shared/weather');
  const clear = blendFx({ clear: 1 }), cloudy = blendFx({ cloudy: 1 }), rain = blendFx({ rain: 1 }), snow = blendFx({ snow: 1 });
  const NIGHT = 0, NOON = 1;
  const run = (seconds: number, fx: typeof clear, cold: number, from = NO_GROUND) => {
    let g = from;
    for (let t = 0; t < seconds; t += 5) g = stepGround(g, fx, 5, cold);
    return g;
  };
  // How cold: summer never; a clear winter night is coldest; sun and rain warm things up.
  for (const fx of [clear, cloudy, rain, snow]) for (const day of [NIGHT, NOON]) assert.equal(coldness(SEASON_CHILL.summer, fx, day), 0, 'summer never freezes');
  const winter = SEASON_CHILL.winter;
  assert.ok(coldness(winter, clear, NIGHT) > coldness(winter, cloudy, NIGHT), 'clear nights are colder than cloudy ones');
  assert.ok(coldness(winter, clear, NIGHT) > coldness(winter, clear, NOON), 'nights are colder than days');
  assert.ok(coldness(winter, rain, NIGHT) < FREEZE.frost.forms, 'rain is too mild to freeze');
  // A clear winter night: frost in a few minutes, the pond iced over within a game night.
  const night = run(FREEZE.ice.formSeconds * 1.1, clear, coldness(winter, clear, NIGHT));
  assert.equal(night.frost, 1, 'frosted');
  assert.equal(night.ice, 1, 'pond frozen');
  // The morning sun burns the frost off long before the ice melts.
  const morning = run(FREEZE.frost.meltSeconds * 1.1, clear, coldness(winter, clear, NOON), night);
  assert.equal(morning.frost, 0, 'frost gone by mid-morning');
  assert.ok(morning.ice > 0.5, 'the pond is still frozen');
  // A cloudy winter day neither forms nor melts ice; rain thaws it twice as fast.
  const grey = coldness(winter, cloudy, NOON);
  assert.ok(grey > FREEZE.ice.melts && grey < FREEZE.ice.forms, 'a grey winter day holds the ice');
  assert.equal(run(600, cloudy, grey, night).ice, 1);
  const thawed = run(FREEZE.ice.meltSeconds / 2 * 1.05, rain, coldness(winter, rain, NOON), night);
  assert.equal(thawed.ice, 0, 'rain thaws a pond in half the time');
  // Frozen puddles don't dry, and settled snow doesn't melt while it's freezing.
  const icyPuddles = run(600, clear, coldness(winter, clear, NIGHT), { ...night, wet: 0.8 });
  assert.equal(icyPuddles.wet, 0.8, 'frozen puddles stay');
  assert.equal(run(600, clear, coldness(winter, clear, NIGHT), { ...night, snow: 0.9 }).snow, 0.9, 'snow lingers in the cold');
  assert.ok(run(600, clear, coldness(winter, clear, NOON), { ...NO_GROUND, snow: 0.9 }).snow < 0.9, 'and melts in the sun');
  // Late November: clear nights frost, but it's not yet cold enough to freeze the ponds.
  const lateAutumn = coldness(seasonChill(Date.UTC(2026, 10, 27)), clear, NIGHT);
  assert.ok(lateAutumn > FREEZE.frost.forms && lateAutumn < FREEZE.ice.forms, `late-autumn frosts without ice (${lateAutumn.toFixed(2)})`);
  assert.ok(coldness(seasonChill(Date.UTC(2026, 9, 10)), clear, NIGHT) < FREEZE.frost.forms, 'early autumn nights stay frost-free');
});

test('the replayed ground carries frost and ice, so arrivals see the same frozen pond', () => {
  // Find a winter moment after a clear night: somebody arriving then sees ice.
  let found = false;
  for (let d = 0; d < 20 && !found; d++) {
    const t = Date.UTC(2026, 0, 5 + d, 0, 0);
    for (let k = 0; k < 30 && !found; k++) {
      const at = t + k * 48 * 60 * 1000 + 5 * 60 * 1000; // around each game dawn
      const g = groundAt(at, WX);
      assert.ok(g.frost >= 0 && g.frost <= 1 && g.ice >= 0 && g.ice <= 1);
      if (g.ice > 0.3) found = true;
      assert.deepEqual(groundAt(at, WX), g, 'the same moment gives the same ground');
    }
  }
  assert.ok(found, 'some winter dawn has ice on the ponds');
  for (let k = 0; k < 40; k++) assert.equal(groundAt(Date.UTC(2026, 6, 10) + k * 3_600_000, WX).ice, 0, 'never in July');
});

test('rain and snow fall at the same density in every outdoor room, capped for the biggest', async () => {
  const { fallScale } = await import('../client/src/render/weather');
  const outdoor = Object.values(SHAPES).filter(s => s.outdoor);
  const balcony = SHAPES.balcony;
  assert.ok(balcony, 'the balcony is an outdoor shape');
  // Drops per tile match in every room under the cap, so a balcony isn't drenched.
  const perTile = (s: { width: number; depth: number }) => fallScale(s) / (s.width * s.depth);
  const uncapped = outdoor.filter(s => fallScale(s) < 3);
  assert.ok(uncapped.length > 1, 'more than one room falls under the cap');
  for (const s of uncapped) assert.ok(Math.abs(perTile(s) - perTile(balcony)) < 1e-9, `${s.id} density matches the balcony`);
  // A large place gets more drops than a small one, but never more than the cap allows.
  const biggest = outdoor.reduce((a, b) => (a.width * a.depth > b.width * b.depth ? a : b));
  assert.ok(fallScale(biggest) > fallScale(balcony) && fallScale(biggest) <= 3, `${biggest.id} scale ${fallScale(biggest)}`);
});
