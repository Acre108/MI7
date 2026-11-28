// One sky for the whole block. The forecast is a pure function of the clock and
// a seed, so the server never stores it, every process agrees, a restart picks up
// where it left off, and tests can check any moment.

import { daylight, minuteOfDay } from './daytime';

export type WeatherKind = 'clear' | 'cloudy' | 'breezy' | 'drizzle' | 'rain' | 'storm' | 'fog' | 'snow';
export const WEATHER_KINDS: WeatherKind[] = ['clear', 'cloudy', 'breezy', 'drizzle', 'rain', 'storm', 'fog', 'snow'];

export const SLOT_MS = 20 * 60 * 1000;
/** Visuals and sound blend from the previous condition over this long at the start of a slot. */
export const RAMP_MS = 90 * 1000;
export const RAINBOW_MS = 6 * 60 * 1000;
/** The chain restarts from the season's base odds every this many slots (4 days). */
const EPOCH_SLOTS = 4 * 72;

export interface GroundState {
  /** 0 = dry, 1 = soaked (puddles everywhere). */
  wet: number;
  /** 0 = bare, 1 = fully white. */
  snow: number;
  /** 0 = none, 1 = a thick white rime on every upward surface (cold mornings). */
  frost: number;
  /** 0 = open water, 1 = ponds frozen over (and puddles icy). Cosmetic: ice isn't walkable. */
  ice: number;
}

export interface WeatherState {
  kind: WeatherKind;
  prev: WeatherKind;
  next: WeatherKind;
  since: number;
  until: number;
  /** Server time a rainbow fades out, or 0 for none. */
  rainbowUntil: number;
  /** The server's hemisphere, so clients can blend the seasons' look (shared/seasons.ts). */
  hemisphere: 'north' | 'south';
  /** The block's season (in the server's hemisphere), for seasonal shop items. */
  season: Season;
  /** How wet and snowy the ground was at `at`, so arrivals see the same Court. */
  ground: GroundState;
  at: number;
}

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** Starting odds per season (percent). The Markov chain below keeps exactly these
 *  as its long-run proportions while making weather build up and clear gradually. */
export const SEASON_ODDS: Record<Season, Record<WeatherKind, number>> = {
  spring: { clear: 35, cloudy: 20, breezy: 15, drizzle: 15, rain: 10, storm: 2, fog: 3, snow: 0 },
  summer: { clear: 50, cloudy: 15, breezy: 15, drizzle: 5, rain: 7, storm: 6, fog: 2, snow: 0 },
  autumn: { clear: 25, cloudy: 20, breezy: 15, drizzle: 12, rain: 13, storm: 4, fog: 11, snow: 0 },
  winter: { clear: 25, cloudy: 25, breezy: 10, drizzle: 8, rain: 8, storm: 1, fog: 8, snow: 15 },
};

/** Which conditions can follow each other directly (undirected). */
export const WEATHER_EDGES: [WeatherKind, WeatherKind][] = [
  ['clear', 'cloudy'], ['clear', 'breezy'], ['clear', 'fog'],
  ['cloudy', 'breezy'], ['cloudy', 'drizzle'], ['cloudy', 'fog'], ['cloudy', 'snow'], ['cloudy', 'rain'],
  ['breezy', 'drizzle'], ['drizzle', 'rain'], ['rain', 'storm'],
];
const NEIGHBOURS: Record<WeatherKind, WeatherKind[]> = Object.fromEntries(WEATHER_KINDS.map((k) => [k,
  WEATHER_EDGES.flatMap(([a, b]) => (a === k ? [b] : b === k ? [a] : []))])) as Record<WeatherKind, WeatherKind[]>;

export interface WeatherOptions {
  seed: string;
  /** Southern hemisphere flips the seasons. */
  hemisphere?: 'north' | 'south';
}

export function seasonAt(t: number, hemisphere: 'north' | 'south' = 'north'): Season {
  let m = new Date(t).getUTCMonth();
  if (hemisphere === 'south') m = (m + 6) % 12;
  return m < 2 || m === 11 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn';
}

// The look of the seasons blends across each change (shared/seasons.ts), and so does how
// cold it gets (coldness below), so the blend lives here beside seasonAt.
const DAY = 24 * 60 * 60 * 1000;
/** The look blends over this many days either side of a season's first day. */
export const SEASON_BLEND_DAYS = 7;

/** The first day (UTC midnight) of the season after the one at t. */
function nextSeasonStart(t: number, hemisphere: 'north' | 'south'): number {
  const now = seasonAt(t, hemisphere);
  const d = new Date(t);
  // Seasons change on the 1st of a month: walk forward month by month until it differs.
  for (let i = 1; i <= 3; i++) {
    const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + i, 1);
    if (seasonAt(start, hemisphere) !== now) return start;
  }
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 3, 1);
}

/** How much each season shows at time t: one season mid-season, two near a change.
 *  The weights sum to 1 and move smoothly through each change. */
export function seasonMix(t: number, hemisphere: 'north' | 'south' = 'north'): Partial<Record<Season, number>> {
  const span = SEASON_BLEND_DAYS * DAY;
  const now = seasonAt(t, hemisphere);
  const next = nextSeasonStart(t, hemisphere);
  if (next - t < span) {
    // Approaching the change: lean into the next season.
    const after = seasonAt(next, hemisphere);
    const k = 0.5 * (1 - (next - t) / span);
    return { [now]: 1 - k, [after]: k };
  }
  const prev = seasonAt(t - span, hemisphere);
  if (prev !== now) {
    // Just after a change: the last season is still letting go.
    const start = nextSeasonStart(t - span, hemisphere);
    const k = 0.5 * (1 - (t - start) / span);
    return { [prev]: k, [now]: 1 - k };
  }
  return { [now]: 1 };
}

// ---------------------------------------------------------------- deterministic randomness

function hash(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

function pick(odds: Record<WeatherKind, number>, r: number): WeatherKind {
  const total = WEATHER_KINDS.reduce((s, k) => s + odds[k], 0);
  let x = r * total;
  for (const k of WEATHER_KINDS) { x -= odds[k]; if (x < 0) return k; }
  return 'clear';
}

/** One Metropolis–Hastings step: propose a neighbour, accept so the long-run mix matches `odds`. */
function step(from: WeatherKind, odds: Record<WeatherKind, number>, r1: number, r2: number, r3: number): WeatherKind {
  if (odds[from] <= 0) return pick(odds, r1); // e.g. snow lingering into March
  if (r1 < 0.35) return from; // extra stickiness: conditions last about an hour on average
  const nb = NEIGHBOURS[from];
  const to = nb[Math.floor(r2 * nb.length)];
  const accept = (odds[to] * nb.length) / (odds[from] * NEIGHBOURS[to].length);
  return r3 < accept ? to : from;
}

// The chain for one epoch is cheap (≤ 288 steps) but called often; keep the last few.
const chainCache = new Map<string, WeatherKind[]>();

function epochChain(epoch: number, o: WeatherOptions): WeatherKind[] {
  const key = `${o.seed}|${o.hemisphere ?? 'north'}|${epoch}`;
  let chain = chainCache.get(key);
  if (chain) return chain;
  chain = [];
  const t0 = epoch * EPOCH_SLOTS * SLOT_MS;
  let k = pick(SEASON_ODDS[seasonAt(t0, o.hemisphere)], hash(`${key}|start`));
  for (let i = 0; i < EPOCH_SLOTS; i++) {
    if (i > 0) {
      const odds = SEASON_ODDS[seasonAt(t0 + i * SLOT_MS, o.hemisphere)];
      k = step(k, odds, hash(`${key}|${i}|a`), hash(`${key}|${i}|b`), hash(`${key}|${i}|c`));
    }
    chain.push(k);
  }
  if (chainCache.size > 6) chainCache.delete(chainCache.keys().next().value!);
  chainCache.set(key, chain);
  return chain;
}

/** The condition for slot number `slot` (slot = floor(t / SLOT_MS)). */
export function kindForSlot(slot: number, o: WeatherOptions): WeatherKind {
  const epoch = Math.floor(slot / EPOCH_SLOTS);
  return epochChain(epoch, o)[slot - epoch * EPOCH_SLOTS];
}

function rainbowFor(slot: number, kind: WeatherKind, prev: WeatherKind, o: WeatherOptions): number {
  const wet = prev === 'drizzle' || prev === 'rain' || prev === 'storm';
  if (!wet || (kind !== 'clear' && kind !== 'cloudy')) return 0;
  return hash(`${o.seed}|rainbow|${slot}`) < 0.5 ? slot * SLOT_MS + RAINBOW_MS : 0;
}

/** The weather at time t, without the ground (cheap). */
export function weatherSlotAt(t: number, o: WeatherOptions): Omit<WeatherState, 'ground' | 'at'> {
  const slot = Math.floor(t / SLOT_MS);
  const kind = kindForSlot(slot, o);
  const prev = kindForSlot(slot - 1, o);
  return {
    kind, prev, next: kindForSlot(slot + 1, o),
    since: slot * SLOT_MS, until: (slot + 1) * SLOT_MS,
    rainbowUntil: rainbowFor(slot, kind, prev, o),
    season: seasonAt(slot * SLOT_MS, o.hemisphere),
    hemisphere: o.hemisphere ?? 'north',
  };
}

/** The full weather state at time t, including how wet and snowy the ground is. */
export function weatherAt(t: number, o: WeatherOptions): WeatherState {
  return { ...weatherSlotAt(t, o), ground: groundAt(t, o), at: t };
}

// ---------------------------------------------------------------- blending

const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

/** How far the current condition has faded in (0 at the slot start, 1 after RAMP_MS). */
export function weatherIntensity(w: Pick<WeatherState, 'kind' | 'prev' | 'since'>, t: number): number {
  if (w.kind === w.prev) return 1;
  return smooth((t - w.since) / RAMP_MS);
}

/** Weights of each condition at time t; they sum to 1 and change continuously across slots. */
export function weatherMix(w: Pick<WeatherState, 'kind' | 'prev' | 'since'>, t: number): Partial<Record<WeatherKind, number>> {
  const f = weatherIntensity(w, t);
  if (f >= 1) return { [w.kind]: 1 };
  return { [w.prev]: 1 - f, [w.kind]: f };
}

/** What each condition does to the world, 0–1 each. Shared so the ground model,
 *  the renderer and the sound all agree. */
export interface WeatherFx {
  rain: number;   // rain particles and rain sound
  snow: number;   // snowflakes
  wind: number;   // sway, slant and wind sound
  cloud: number;  // how much the sun is dimmed
  fog: number;
  birds: number;
  leaves: number; // blown leaves and petals
  storm: number;  // heavy low rain band; lightning
}

export const WEATHER_FX: Record<WeatherKind, WeatherFx> = {
  clear:   { rain: 0,    snow: 0, wind: 0.08, cloud: 0,    fog: 0,   birds: 1,    leaves: 0,   storm: 0 },
  cloudy:  { rain: 0,    snow: 0, wind: 0.15, cloud: 0.5,  fog: 0,   birds: 0.6,  leaves: 0,   storm: 0 },
  breezy:  { rain: 0,    snow: 0, wind: 0.65, cloud: 0.25, fog: 0,   birds: 0.5,  leaves: 1,   storm: 0 },
  drizzle: { rain: 0.3,  snow: 0, wind: 0.2,  cloud: 0.65, fog: 0.1, birds: 0,    leaves: 0,   storm: 0 },
  rain:    { rain: 0.75, snow: 0, wind: 0.35, cloud: 0.8,  fog: 0.15, birds: 0,   leaves: 0,   storm: 0 },
  storm:   { rain: 1,    snow: 0, wind: 0.85, cloud: 0.95, fog: 0.2, birds: 0,    leaves: 0.3, storm: 1 },
  fog:     { rain: 0,    snow: 0, wind: 0.05, cloud: 0.6,  fog: 1,   birds: 0.25, leaves: 0,   storm: 0 },
  snow:    { rain: 0,    snow: 1, wind: 0.2,  cloud: 0.55, fog: 0.25, birds: 0,   leaves: 0,   storm: 0 },
};

export function blendFx(mix: Partial<Record<WeatherKind, number>>): WeatherFx {
  const out: WeatherFx = { rain: 0, snow: 0, wind: 0, cloud: 0, fog: 0, birds: 0, leaves: 0, storm: 0 };
  for (const [k, wgt] of Object.entries(mix) as [WeatherKind, number][]) {
    const fx = WEATHER_FX[k];
    for (const key of Object.keys(out) as (keyof WeatherFx)[]) out[key] += fx[key] * wgt;
  }
  return out;
}

// ---------------------------------------------------------------- ground

// ---------------------------------------------------------------- cold, frost and ice

/** How cold each season runs before the time of day and the sky have their say. Summer
 *  never freezes; autumn and spring nights only frost as the season turns toward winter. */
export const SEASON_CHILL: Record<Season, number> = { spring: 0.2, summer: 0, autumn: 0.3, winter: 0.62 };

/** How cold it is right now, 0 (mild) to 1 (bitter). `chill` is the season's (blended across
 *  a change, see `seasonChill`), `day` is daylight from shared/daytime.ts (1 = full sun).
 *  Clear nights are coldest; snow keeps it cold; rain and daytime sun warm things up. */
export function coldness(chill: number, fx: WeatherFx, day: number): number {
  if (chill <= 0) return 0;
  const clear = 1 - Math.min(1, fx.cloud), night = 1 - day;
  const c = chill + 0.28 * night * (0.4 + 0.6 * clear) + 0.15 * fx.snow - 0.35 * fx.rain - 0.25 * day * clear;
  return Math.min(1, Math.max(0, c));
}

/** The season's chill at time t, blended across a change like the seasons' look. */
export function seasonChill(t: number, hemisphere: 'north' | 'south' = 'north'): number {
  return Object.entries(seasonMix(t, hemisphere)).reduce((n, [s, w]) => n + SEASON_CHILL[s as Season] * (w ?? 0), 0);
}

/** When frost and ice form and go, and how fast (seconds for the whole way). Each melts
 *  only once it's properly milder than it formed, so a cloudy winter day keeps the ponds. */
export const FREEZE = {
  frost: { forms: 0.62, melts: 0.5, formSeconds: 240, meltSeconds: 150 },
  ice: { forms: 0.72, melts: 0.42, formSeconds: 900, meltSeconds: 1500 },
};

// ---------------------------------------------------------------- ground

/** Advance the ground by dt seconds. Rain soaks it in about two minutes and it dries in
 *  about five; snow settles over about four minutes and melts over about ten. With `cold`
 *  (from `coldness`): frost rimes it on cold nights and burns off in the sun, ponds ice
 *  over in a long cold spell, frozen puddles don't dry, and snow doesn't melt while it's
 *  freezing. Rain thaws everything twice as fast. */
export function stepGround(g: GroundState, fx: WeatherFx, dt: number, cold = 0): GroundState {
  const raining = fx.rain > 0.05, thaw = raining ? 2 : 1;
  const frozen = g.ice > 0.5 && !raining;
  const wet = raining ? g.wet + (fx.rain * dt) / 90 : frozen ? g.wet : g.wet - dt / 300;
  const freezing = cold > FREEZE.frost.melts;
  const snow = fx.snow > 0.05 ? g.snow + (fx.snow * dt) / 240 : freezing && !raining ? g.snow : g.snow - dt / (raining ? 240 : 600);
  const step = (v: number, r: typeof FREEZE.frost) =>
    cold > r.forms && !raining ? v + dt / r.formSeconds : cold < r.melts || raining ? v - (thaw * dt) / r.meltSeconds : v;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return { wet: clamp(wet), snow: clamp(snow), frost: clamp(step(g.frost, FREEZE.frost)), ice: clamp(step(g.ice, FREEZE.ice)) };
}

export const NO_GROUND: GroundState = { wet: 0, snow: 0, frost: 0, ice: 0 };

/** Replay the last two hours of weather and daylight to find how wet, snowy, frosted and
 *  frozen the ground is at t (long enough for a pond to have iced over in the night). */
export function groundAt(t: number, o: WeatherOptions): GroundState {
  const STEP = 30_000;
  let g: GroundState = NO_GROUND;
  for (let ti = t - 2 * 60 * 60 * 1000; ti < t; ti += STEP) {
    const fx = blendFx(weatherMix(weatherSlotAt(ti, o), ti));
    g = stepGround(g, fx, STEP / 1000, coldness(seasonChill(ti, o.hemisphere), fx, daylight(minuteOfDay(ti))));
  }
  return g;
}

// ---------------------------------------------------------------- people out in it

/** Is it raining or snowing enough to put an umbrella up? */
export function umbrellaWeather(fx: Pick<WeatherFx, 'rain' | 'snow'>): boolean {
  return fx.rain > 0.1 || fx.snow > 0.1;
}

/** How fast someone out in full rain soaks through (about 40 s), how damp they get under
 *  an open umbrella (splashed legs, no more), and how fast they dry (about a minute). */
export const SOAK = { rate: 1 / 40, underUmbrella: 0.25, dry: 1 / 60 };

/** Advance one person's wetness (0–1) by dt seconds. `umbrella` is how open theirs is
 *  (0–1). Only rain soaks; snow, shelter and indoors let them dry. Purely cosmetic:
 *  there is no penalty for standing in the rain. */
export function stepSoak(soak: number, fx: Pick<WeatherFx, 'rain'>, exposed: boolean, umbrella: number, dt: number): number {
  const rain = exposed && fx.rain > 0.05 ? fx.rain : 0;
  // In the rain they soak up to the cap (lower under an umbrella) and dry down to it.
  const cap = rain > 0 ? 1 - umbrella * (1 - SOAK.underUmbrella) : 0;
  const next = soak < cap ? Math.min(cap, soak + rain * SOAK.rate * dt) : Math.max(cap, soak - SOAK.dry * dt);
  return Math.min(1, Math.max(0, next));
}

// ---------------------------------------------------------------- words for the HUD

export const WEATHER_LABEL: Record<WeatherKind, string> = {
  clear: 'Clear', cloudy: 'Cloudy', breezy: 'Breezy', drizzle: 'Drizzle', rain: 'Rain', storm: 'Storm', fog: 'Fog', snow: 'Snow',
};

/** "Rain soon" / "Clearing in about 10 min" for the weather chip tooltip. */
export function forecastLine(w: Pick<WeatherState, 'kind' | 'next' | 'until'>, t: number): string {
  const mins = Math.max(1, Math.round((w.until - t) / 60000));
  if (w.next === w.kind) return `${WEATHER_LABEL[w.kind]} for a while yet`;
  const wetNow = WEATHER_FX[w.kind].rain + WEATHER_FX[w.kind].snow > 0;
  const wetNext = WEATHER_FX[w.next].rain + WEATHER_FX[w.next].snow > 0;
  const what = wetNow && !wetNext ? 'Clearing' : `${WEATHER_LABEL[w.next]}`;
  return `${what} in about ${mins} min`;
}

/** Weather a storey or two up: `wind` (a room's `wind`, 1 = the Court) scales the wind, up
 *  to its full strength, and blows a few leaves about whenever it's breezy. Changes `fx`. */
export function windAloft(fx: WeatherFx, wind: number): WeatherFx {
  if (wind === 1) return fx;
  const calm = fx.wind;
  fx.wind = Math.min(1, calm * wind);
  fx.leaves = Math.min(1, fx.leaves * wind + Math.max(0, wind - 1) * calm * 0.5);
  return fx;
}
