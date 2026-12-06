// `&still`: hold the picture still, so a preview renders the same every time. Visual checks
// (scripts/visual.mjs) open every view this way and compare it with its approved copy.
//
// Imported first of all (main.ts), before anything reads the clock or rolls a dice:
// - the clock is virtual: it starts on a fixed day and moves on exactly one frame per frame,
//   however slowly the frames are drawn, so animations, weather and street life land in the
//   same place every time;
// - Math.random is seeded;
// - the time of day defaults to 11:00, the season to midsummer, the weather to clear (each can
//   still be set with &time, &date and &weather);
// - after STILL_FRAMES frames the room stops drawing, and <html data-still="ready"> says the
//   picture is final.

const params = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);

/** Whether this page is held still. */
export const STILL = params.has('still');

/** Frames drawn before the picture is final: long enough for doors, cuts, the camera and the
 *  first gusts of weather to settle. */
export const STILL_FRAMES = 150;
const FRAME_MS = 1000 / 30;

let frames = 0;

/** Where the virtual clock is moved on: once per frame, by the room's frame loop. */
export const stillClock = { advance: () => {} };

if (STILL) {
  // A fixed day (midsummer unless &date says otherwise), and the virtual clock from there.
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(params.get('date') ?? '');
  const startDate = m ? Date.UTC(+m[1], +m[2] - 1, +m[3], 11) : Date.UTC(2026, 5, 21, 11);
  let elapsed = 0;
  const RealDate = Date;
  const fixedNow = () => startDate + elapsed;
  performance.now = () => elapsed;
  Date.now = fixedNow;
  // `new Date()` with no arguments reads the virtual clock too.
  globalThis.Date = class extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length) super(...(args as [number]));
      else super(fixedNow());
    }
    static override now() { return fixedNow(); }
  } as DateConstructor;
  stillClock.advance = () => { elapsed += FRAME_MS; };

  // A seeded generator (mulberry32), so every "random" choice is the same each time.
  let seed = 0x5eed;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  if (!params.has('time')) params.set('time', '11:00');
  if (!params.has('date')) params.set('date', '2026-06-21');
  if (!params.has('weather')) params.set('weather', 'clear');
  history.replaceState(null, '', `${location.pathname}?${params.toString().replace(/=(&|$)/g, '$1')}${location.hash}`);
}

/** Called at the top of every frame. Moves the virtual clock on a frame, and returns false once
 *  the picture is final, when the frame should not be drawn. Always true unless held still. */
export function stillFrame(): boolean {
  if (!STILL) return true;
  if (frames >= STILL_FRAMES) return false;
  stillClock.advance();
  frames++;
  if (frames === STILL_FRAMES) requestAnimationFrame(() => { document.documentElement.dataset.still = 'ready'; });
  return true;
}
