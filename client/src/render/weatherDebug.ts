// Debug overrides for the weather view: pin the season (by date), the weather and how cold it
// is, and push the ground straight to frost, ice or snow. Only this browser sees them; the
// server's weather and calendar carry on underneath, like the time-of-day override in
// daylight.ts. The debug menu sets these; WeatherView reads them every frame and reports
// what it's showing in `live`, so the menu can display it.

import type { GroundState, Season, WeatherKind } from '../../../shared/weather';

/** `?date=2026-10-15` in the address starts the season pinned to that day. */
function dateFromUrl(): number | null {
  if (typeof location === 'undefined') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(new URLSearchParams(location.search).get('date') ?? '');
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], 12) : null;
}

export const weatherDebug = {
  /** Pin the season's look and chill to this day (ms), or null to follow the calendar. */
  seasonDate: dateFromUrl() as number | null,
  /** Show this weather instead of the forecast, or null to follow it. */
  kind: null as WeatherKind | null,
  /** Pin how cold it is (0–1), or null to work it out. */
  cold: null as number | null,
  /** Ground values to apply on the next frame (then cleared). */
  ground: null as Partial<GroundState> | null,
};

/** What the weather view showed on its last frame, for the debug menu's readouts. */
export const live = {
  season: {} as Partial<Record<Season, number>>,
  kind: 'clear' as WeatherKind,
  cold: 0,
  ground: { wet: 0, snow: 0, frost: 0, ice: 0 } as GroundState,
};

/** `?snow=1&frost=0.5&wet=1&ice=1` set the ground for previews that have no live weather
 *  (the showroom and the region map's `?settle` page). */
export function previewGround(): GroundState {
  const q = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
  const n = (k: string) => Math.min(1, Math.max(0, Number(q.get(k) ?? 0) || 0));
  return { wet: n('wet'), snow: n('snow'), frost: n('frost'), ice: n('ice') };
}
