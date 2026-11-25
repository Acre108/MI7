// The block's time of day: a pure function of the server clock (shared/daytime.ts).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DAWN, DAY_MS, DUSK, MINUTES_PER_DAY, SUNRISE, SUNSET,
  dayPart, daylight, formatClock, minuteOfDay, msUntil, twilight,
} from '../shared/daytime';

const NOON = 12 * 60;

test('the clock runs through one game day every DAY_MS and wraps cleanly', () => {
  const t0 = Date.UTC(2026, 0, 1);
  const start = minuteOfDay(t0);
  assert.ok(start >= 0 && start < MINUTES_PER_DAY);
  assert.ok(Math.abs(minuteOfDay(t0 + DAY_MS) - start) < 1e-6, 'a day later reads the same time');
  const quarter = minuteOfDay(t0 + DAY_MS / 4);
  assert.ok(Math.abs(((quarter - start + MINUTES_PER_DAY) % MINUTES_PER_DAY) - MINUTES_PER_DAY / 4) < 1e-6);
  // Times before the epoch still land inside the day.
  const before = minuteOfDay(-1);
  assert.ok(before >= 0 && before < MINUTES_PER_DAY);
});

test('the twilight times run in order through the day', () => {
  assert.ok(0 < DAWN && DAWN < SUNRISE && SUNRISE < NOON && NOON < SUNSET && SUNSET < DUSK && DUSK < MINUTES_PER_DAY);
});

test('daylight is full by day, gone at night, and eases smoothly in between', () => {
  assert.equal(daylight(NOON), 1);
  assert.equal(daylight(0), 0);
  assert.equal(daylight(SUNRISE), 1);
  assert.equal(daylight(DAWN), 0);
  assert.equal(daylight(SUNSET), 1);
  assert.equal(daylight(DUSK), 0);
  // No jumps anywhere, midnight included.
  for (let m = 0; m <= MINUTES_PER_DAY; m += 0.5) {
    assert.ok(Math.abs(daylight(m + 0.5) - daylight(m)) < 0.02, `jump at ${m}`);
  }
  // Getting lighter through dawn, darker through dusk.
  for (let m = DAWN; m < SUNRISE; m += 5) assert.ok(daylight(m + 5) >= daylight(m));
  for (let m = SUNSET; m < DUSK; m += 5) assert.ok(daylight(m + 5) <= daylight(m));
});

test('twilight glows only around dawn and dusk', () => {
  assert.equal(twilight(NOON), 0);
  assert.equal(twilight(0), 0);
  assert.ok(Math.abs(twilight((DAWN + SUNRISE) / 2) - 1) < 1e-9);
  assert.ok(Math.abs(twilight((SUNSET + DUSK) / 2) - 1) < 1e-9);
});

test('each part of the day starts where the light changes', () => {
  assert.equal(dayPart(DAWN - 1), 'night');
  assert.equal(dayPart(DAWN), 'dawn');
  assert.equal(dayPart(SUNRISE), 'morning');
  assert.equal(dayPart(NOON), 'afternoon');
  assert.equal(dayPart(SUNSET), 'evening');
  assert.equal(dayPart(DUSK), 'night');
  assert.equal(dayPart(0), 'night');
});

test('the clock reads in 12- and 24-hour time', () => {
  assert.equal(formatClock(0), '12:00 am');
  assert.equal(formatClock(NOON), '12:00 pm');
  assert.equal(formatClock(SUNSET), `${Math.floor(SUNSET / 60) - 12}:${String(SUNSET % 60).padStart(2, '0')} pm`);
  assert.equal(formatClock(9 * 60 + 5.9), '9:05 am', 'rounds down to the minute');
  assert.equal(formatClock(0, true), '00:00');
  assert.equal(formatClock(MINUTES_PER_DAY - 1, true), '23:59');
  assert.equal(formatClock(MINUTES_PER_DAY + 30, true), '00:30', 'wraps past midnight');
});

test('msUntil counts forward through midnight in real time', () => {
  assert.equal(msUntil(NOON, NOON), 0);
  assert.equal(msUntil(NOON, 0), DAY_MS / 2);
  assert.equal(msUntil(0, NOON + MINUTES_PER_DAY / 4), DAY_MS / 4);
});
