// The block's time of day. Like the weather, it's a pure function of the server
// clock, so everyone on the block sees the same sky and nothing is stored.
//
// A game day is much shorter than a real one, so a single visit sees the light
// change and nobody only ever plays at night.

/** Real milliseconds in one game day. */
export const DAY_MS = 48 * 60 * 1000;
export const MINUTES_PER_DAY = 24 * 60;

/** Game minutes (0–1439) at which the light changes. Twilight runs dawn→sunrise and sunset→dusk. */
export const DAWN = 4 * 60 + 30;
export const SUNRISE = 6 * 60 + 30;
export const SUNSET = 19 * 60 + 30;
export const DUSK = 21 * 60 + 30;

/** Minutes past midnight (fractional) at server time `serverNow`. */
export function minuteOfDay(serverNow: number): number {
  const f = (((serverNow % DAY_MS) + DAY_MS) % DAY_MS) / DAY_MS;
  return f * MINUTES_PER_DAY;
}

const smooth = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 1 in full daylight, 0 at night, easing through dawn and dusk. */
export function daylight(minute: number): number {
  const m = ((minute % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return Math.min(smooth(m, DAWN, SUNRISE), 1 - smooth(m, SUNSET, DUSK));
}

/** 0–1: how golden the light is. It peaks halfway through dawn and dusk and is 0 at noon and midnight. */
export function twilight(minute: number): number {
  const d = daylight(minute);
  return 4 * d * (1 - d);
}

export type DayPart = 'dawn' | 'morning' | 'afternoon' | 'evening' | 'night';

export const DAY_PART_LABEL: Record<DayPart, string> = {
  dawn: 'Dawn', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Night',
};

export function dayPart(minute: number): DayPart {
  const m = ((minute % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  if (m >= DAWN && m < SUNRISE) return 'dawn';
  if (m >= SUNRISE && m < 12 * 60) return 'morning';
  if (m >= 12 * 60 && m < SUNSET) return 'afternoon';
  if (m >= SUNSET && m < DUSK) return 'evening';
  return 'night';
}

/** "7:05 pm", or "19:05" with `h24`. Rounds down to the minute. */
export function formatClock(minute: number, h24 = false): string {
  const total = Math.floor(((minute % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY);
  const hh = Math.floor(total / 60), mm = String(total % 60).padStart(2, '0');
  if (h24) return `${String(hh).padStart(2, '0')}:${mm}`;
  return `${hh % 12 === 0 ? 12 : hh % 12}:${mm} ${hh < 12 ? 'am' : 'pm'}`;
}

/** Real milliseconds the game clock takes to go from minute `from` to minute `minute`. */
export function msUntil(minute: number, from: number): number {
  const ahead = (((minute - from) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return (ahead / MINUTES_PER_DAY) * DAY_MS;
}
