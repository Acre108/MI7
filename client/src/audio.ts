// Tiny synthesised sound effects (no audio files): soft pops, clicks and chimes.
// Effects and weather ambience have their own volume, both feeding one master.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let fxBus: GainNode | null = null;
let ambBus: GainNode | null = null;

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
const num = (v: string | null, d: number) => { const n = v === null ? NaN : Number(v); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : d; };

export type WeatherDetail = 'full' | 'light' | 'off';

export interface AudioSettings {
  sfx: boolean;
  sfxVolume: number;
  ambience: boolean;
  ambienceVolume: number;
  /** How much weather to draw: particles, puddles, cloud shadows. */
  detail: WeatherDetail;
}

const legacyOff = read('pc.sound') === 'off';
const smallScreen = typeof window !== 'undefined' && (window.devicePixelRatio > 2 || Math.min(window.innerWidth, window.innerHeight) < 600);
export const settings: AudioSettings = {
  sfx: !legacyOff,
  sfxVolume: num(read('pc.sfxVol'), 1),
  // Anyone who muted before ambience existed stays muted: no surprise rain.
  ambience: read('pc.ambience') === null ? !legacyOff : read('pc.ambience') === 'on',
  ambienceVolume: num(read('pc.ambVol'), 0.5),
  detail: (['full', 'light', 'off'] as const).find((d) => d === read('pc.weatherDetail')) ?? (smallScreen ? 'light' : 'full'),
};

const listeners = new Set<(s: AudioSettings) => void>();
export function onAudioSettings(fn: (s: AudioSettings) => void) { listeners.add(fn); return () => listeners.delete(fn); }

export function updateSettings(patch: Partial<AudioSettings>) {
  Object.assign(settings, patch);
  write('pc.sound', settings.sfx ? 'on' : 'off');
  write('pc.sfxVol', String(settings.sfxVolume));
  write('pc.ambience', settings.ambience ? 'on' : 'off');
  write('pc.ambVol', String(settings.ambienceVolume));
  write('pc.weatherDetail', settings.detail);
  applyLevels();
  for (const fn of listeners) fn(settings);
}

function applyLevels() {
  if (!ctx || !fxBus || !ambBus) return;
  const t = ctx.currentTime;
  fxBus.gain.setTargetAtTime(settings.sfx ? settings.sfxVolume : 0, t, 0.05);
  // Ambience sits at half the effects level at the same slider position.
  ambBus.gain.setTargetAtTime(settings.ambience ? settings.ambienceVolume * 0.5 : 0, t, 0.3);
}

/** The shared audio context (created on first use, resumed if the browser paused it). */
export function audioContext(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
    fxBus = ctx.createGain();
    ambBus = ctx.createGain();
    fxBus.gain.value = 0; ambBus.gain.value = 0;
    fxBus.connect(master); ambBus.connect(master);
    applyLevels();
  }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {});
  return ctx;
}

export function ambienceBus(): GainNode { audioContext(); return ambBus!; }
export function hasAudioContext() { return !!ctx; }

function tone(freq: number, dur: number, opts: { type?: OscillatorType; to?: number; delay?: number; vol?: number } = {}) {
  if (!settings.sfx) return;
  const c = audioContext();
  const t0 = c.currentTime + (opts.delay ?? 0);
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, t0);
  if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opts.vol ?? 0.5, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(fxBus!);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export const sfx = {
  click: () => tone(720, 0.07, { type: 'triangle', to: 520, vol: 0.35 }),
  pop: () => tone(520, 0.12, { to: 260, vol: 0.5 }),
  place: () => { tone(330, 0.1, { to: 180, vol: 0.55 }); tone(660, 0.08, { type: 'triangle', delay: 0.04, vol: 0.2 }); },
  lift: () => tone(260, 0.1, { to: 480, vol: 0.4 }),
  blip: () => tone(880, 0.06, { type: 'sine', to: 990, vol: 0.18 }),
  /** A latch and a soft swing, for walking through a door. */
  door: () => { tone(1250, 0.03, { type: 'square', vol: 0.05 }); tone(210, 0.22, { type: 'triangle', to: 150, delay: 0.04, vol: 0.22 }); },
  nope: () => { tone(220, 0.09, { type: 'triangle', vol: 0.35 }); tone(180, 0.12, { type: 'triangle', delay: 0.08, vol: 0.35 }); },
  coin: () => { tone(988, 0.08, { type: 'triangle', vol: 0.3 }); tone(1319, 0.16, { type: 'triangle', delay: 0.07, vol: 0.3 }); },
  chime: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, { delay: i * 0.09, vol: 0.3 })),
  flip: () => tone(600, 0.05, { type: 'square', to: 900, vol: 0.08 }),
  right: () => { tone(660, 0.1, { vol: 0.35 }); tone(990, 0.16, { delay: 0.08, vol: 0.3 }); },
  wrong: () => tone(300, 0.2, { type: 'triangle', to: 200, vol: 0.3 }),
  /** Wind Chimes: chime i of a major-pentatonic set, a bright strike with a soft overtone. */
  chimeNote: (i: number) => {
    const f = CHIME_NOTES[i % CHIME_NOTES.length];
    tone(f, 0.9, { vol: 0.32 });
    tone(f * 2.76, 0.35, { vol: 0.06 });
  },
};
const CHIME_NOTES = [523.25, 659.25, 783.99, 880.0, 1046.5, 1174.66];

/** True when both effects and ambience are off. */
export function isMuted() { return !settings.sfx && !settings.ambience; }
export function setMuted(m: boolean) { updateSettings({ sfx: !m, ambience: !m }); }

// Browsers only allow audio after a click or key press: start on the first one.
const unlockEvents = ['pointerdown', 'keydown'] as const;
function unlock() {
  if (settings.sfx || settings.ambience) audioContext();
  for (const e of unlockEvents) window.removeEventListener(e, unlock, true);
}
if (typeof window !== 'undefined') for (const e of unlockEvents) window.addEventListener(e, unlock, true);

// A hidden tab makes no sound and does no audio work.
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend().catch(() => {});
  else ctx.resume().catch(() => {});
});
