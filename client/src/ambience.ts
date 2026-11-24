// Weather ambience, synthesised in Web Audio like the rest of the game's sound:
// looped noise beds for rain and wind, single taps for drops, FM chirps for birds
// and a filtered rumble for thunder. Indoors everything goes through a low-pass
// so a flat hears the weather muffled.
//
//  noise beds ─┬─ rain bed (pink, band-pass) ─┐
//              ├─ storm band (brown, ~600 Hz) ┼─→ weather bus ─→ indoor filter ─→ indoor gain ─→ ambience bus
//              └─ wind (brown, wandering LP) ─┘        ↑
//  drops, birds, thunder (one-shot nodes) ─────────────┘

import type { WeatherFx } from '../../shared/weather';
import { ambienceBus, audioContext, hasAudioContext, settings } from './audio';

interface Graph {
  ctx: AudioContext;
  white: AudioBuffer;
  bus: GainNode;
  filter: BiquadFilterNode;
  indoor: GainNode;
  rainBand: BiquadFilterNode;
  rainGain: GainNode;
  stormGain: GainNode;
  windFilter: BiquadFilterNode;
  windGain: GainNode;
}

function noiseBuffer(ctx: AudioContext, colour: 'white' | 'pink' | 'brown'): AudioBuffer {
  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (colour === 'white') d[i] = w * 0.5;
    else if (colour === 'pink') {
      // Paul Kellet's refined pink filter.
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    } else {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
  }
  // Cross-fade the loop point so the bed never clicks.
  const fade = Math.floor(ctx.sampleRate * 0.05);
  for (let i = 0; i < fade; i++) { const k = i / fade; d[i] = d[i] * k + d[len - fade + i] * (1 - k); }
  return buf;
}

export class Ambience {
  private g: Graph | null = null;
  private brown: AudioBuffer | null = null;
  private outdoor = false;
  private fx: WeatherFx | null = null;
  private sheltered = false;
  private acc = 0;
  private dropDebt = 0;
  private wander = 0.5;
  private gust = 0;
  private nextGust = 8;
  private nextPhrase = 3;
  private clock = 0;

  /** Called every frame with the blended weather. Builds the graph lazily, and only
   *  once the browser has let the page make sound. */
  update(fx: WeatherFx, outdoor: boolean, sheltered: boolean, dt: number) {
    this.fx = fx;
    this.sheltered = sheltered;
    if (outdoor !== this.outdoor) { this.outdoor = outdoor; this.applyScene(); }
    if (!settings.ambience || !hasAudioContext() || document.hidden) return;
    const g = this.graph();
    this.clock += dt;
    this.drops(g, fx, dt);
    this.acc += dt;
    if (this.acc < 0.1) return;
    const step = this.acc;
    this.acc = 0;
    this.levels(g, fx, step);
    this.birds(g, fx, step);
  }

  /** Thunder for a strike `distance` away (0.2 near, 1 far), heard after the flash. */
  thunder(distance: number) {
    if (!settings.ambience || !hasAudioContext()) return;
    const g = this.graph();
    const { ctx } = g;
    const t0 = ctx.currentTime + 0.4 + distance * 3;
    const peak = (1.05 - distance * 0.65) * 0.6;
    const decay = 2 + distance * 3;
    const src = ctx.createBufferSource();
    src.buffer = this.brown!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420 - distance * 160, t0);
    lp.frequency.exponentialRampToValueAtTime(60, t0 + decay);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(peak, t0 + 0.06 + distance * 0.3);
    // A few wobbles for the rumble rolling round the buildings.
    for (let i = 1; i <= 3; i++) {
      const at = t0 + 0.3 + distance * 0.3 + i * (0.25 + Math.random() * 0.35);
      env.gain.setTargetAtTime(peak * (0.45 + Math.random() * 0.5), at, 0.08);
    }
    env.gain.setTargetAtTime(0.0001, t0 + decay * 0.45, decay * 0.22);
    src.connect(lp).connect(env).connect(g.bus);
    src.start(t0, Math.random() * 2);
    src.stop(t0 + decay + 1.5);
    if (distance < 0.4) {
      // A near strike opens with a sharp crack.
      const crack = ctx.createBufferSource();
      crack.buffer = g.white;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 1200;
      const ce = ctx.createGain();
      ce.gain.setValueAtTime(0.0001, t0 - 0.05);
      ce.gain.exponentialRampToValueAtTime(0.35, t0 - 0.04);
      ce.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
      crack.connect(hp).connect(ce).connect(g.bus);
      crack.start(t0 - 0.05, Math.random() * 3);
      crack.stop(t0 + 0.3);
    }
  }

  // ------------------------------------------------------------ internals
  private graph(): Graph {
    if (this.g) return this.g;
    const ctx = audioContext();
    const white = noiseBuffer(ctx, 'white');
    const pink = noiseBuffer(ctx, 'pink');
    this.brown = noiseBuffer(ctx, 'brown');
    const loop = (buf: AudioBuffer) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * 3.5); return s; };

    const bus = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const indoor = ctx.createGain();
    bus.connect(filter).connect(indoor).connect(ambienceBus());

    const rainBand = ctx.createBiquadFilter();
    rainBand.type = 'bandpass'; rainBand.frequency.value = 1800; rainBand.Q.value = 0.6;
    const rainGain = ctx.createGain(); rainGain.gain.value = 0;
    loop(pink).connect(rainBand).connect(rainGain).connect(bus);

    const stormBand = ctx.createBiquadFilter();
    stormBand.type = 'bandpass'; stormBand.frequency.value = 600; stormBand.Q.value = 0.8;
    const stormGain = ctx.createGain(); stormGain.gain.value = 0;
    loop(this.brown).connect(stormBand).connect(stormGain).connect(bus);

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass'; windFilter.frequency.value = 400; windFilter.Q.value = 1.2;
    const windGain = ctx.createGain(); windGain.gain.value = 0;
    loop(this.brown).connect(windFilter).connect(windGain).connect(bus);

    this.g = { ctx, white, bus, filter, indoor, rainBand, rainGain, stormGain, windFilter, windGain };
    this.applyScene(true);
    return this.g;
  }

  private applyScene(instant = false) {
    const g = this.g;
    if (!g) return;
    const t = g.ctx.currentTime, tc = instant ? 0.01 : 0.2;
    // Indoors: about -14 dB through a 500 Hz low-pass.
    g.filter.frequency.setTargetAtTime(this.outdoor ? 16000 : 500, t, tc);
    g.indoor.gain.setTargetAtTime(this.outdoor ? 1 : 0.2, t, tc);
  }

  private levels(g: Graph, fx: WeatherFx, dt: number) {
    const t = g.ctx.currentTime, tc = 0.6;
    // Drizzle is quiet and high; rain is fuller and lower.
    const r = Math.min(1, fx.rain / 0.75);
    g.rainBand.frequency.setTargetAtTime(3000 - 1200 * r, t, tc);
    g.rainGain.gain.setTargetAtTime(fx.rain > 0.01 ? 0.12 + 0.5 * Math.min(1, fx.rain) : 0, t, tc);
    g.stormGain.gain.setTargetAtTime(0.6 * fx.storm, t, tc);
    // Wind wanders on a slow random walk, with an occasional 3–6 s gust.
    this.wander = Math.min(1, Math.max(0, this.wander + (Math.random() - 0.5) * dt * 0.8));
    this.nextGust -= dt;
    if (this.nextGust <= 0 && fx.wind > 0.3) {
      this.nextGust = 6 + Math.random() * 14;
      const len = 3 + Math.random() * 3;
      g.windGain.gain.setTargetAtTime(0.1 + 0.55 * fx.wind, t, len * 0.3);
      this.gust = len;
    }
    if (this.gust > 0) { this.gust -= dt; return; }
    g.windFilter.frequency.setTargetAtTime(200 + 700 * this.wander * (0.4 + fx.wind), t, 1.2);
    g.windGain.gain.setTargetAtTime(fx.wind > 0.03 ? (0.04 + 0.4 * fx.wind) * (0.6 + 0.4 * this.wander) : 0, t, 1.5);
  }

  private drops(g: Graph, fx: WeatherFx, dt: number) {
    if (fx.rain < 0.03) { this.dropDebt = 0; return; }
    // Fewer, louder taps for drizzle; dense quiet ones for rain. Indoors only the
    // odd tick on the window, which bypasses the muffling.
    const rate = (fx.rain < 0.5 ? 6 + fx.rain * 30 : 18 + fx.rain * 26) * (this.outdoor ? 1 : 0.25);
    this.dropDebt += rate * dt;
    while (this.dropDebt >= 1) {
      this.dropDebt -= 1;
      const { ctx } = g;
      const t0 = ctx.currentTime + Math.random() * 0.05;
      const src = ctx.createBufferSource();
      src.buffer = g.white;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      // Under a canopy the taps are hollower, like rain on fabric.
      bp.frequency.value = this.outdoor ? (this.sheltered ? 800 + Math.random() * 300 : 2000 + Math.random() * 3000) : 2400 + Math.random() * 800;
      bp.Q.value = 5;
      const env = ctx.createGain();
      const dur = 0.005 + Math.random() * 0.01;
      const vol = (fx.rain < 0.5 ? 0.5 : 0.28) * (this.outdoor ? (this.sheltered ? 1.3 : 1) : 0.12) * (0.4 + Math.random() * 0.6);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.exponentialRampToValueAtTime(vol, t0 + 0.001);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.02);
      src.connect(bp).connect(env).connect(this.outdoor ? g.bus : ambienceBus());
      src.start(t0, Math.random() * 3.9);
      src.stop(t0 + dur + 0.04);
    }
  }

  private birds(g: Graph, fx: WeatherFx, dt: number) {
    this.nextPhrase -= dt;
    if (this.nextPhrase > 0) return;
    // Rain stops them and they don't sing indoors: look again in a couple of seconds.
    if (!this.outdoor || fx.birds < 0.15 || fx.rain > 0.05) { this.nextPhrase = 2 + Math.random() * 2; return; }
    // Fog (fewer birds) stretches the gaps between phrases.
    this.nextPhrase = (4 + Math.random() * 8) / fx.birds;
    const { ctx } = g;
    const voice = [2400, 3000, 3600][Math.floor(Math.random() * 3)];
    const n = 2 + Math.floor(Math.random() * 4);
    const rising = Math.random() < 0.5;
    let t = ctx.currentTime + 0.05;
    for (let i = 0; i < n; i++) {
      const len = 0.06 + Math.random() * 0.05;
      const f0 = voice * (0.92 + Math.random() * 0.16);
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(rising ? f0 : f0 * 1.35, t);
      osc.frequency.exponentialRampToValueAtTime(rising ? f0 * 1.35 : f0, t + len);
      // A fast warble from a second oscillator.
      const mod = ctx.createOscillator();
      const depth = ctx.createGain();
      mod.frequency.value = 28 + Math.random() * 20;
      depth.gain.value = f0 * 0.05;
      mod.connect(depth).connect(osc.frequency);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.08 * fx.birds, t + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(env).connect(g.bus);
      osc.start(t); mod.start(t);
      osc.stop(t + len + 0.02); mod.stop(t + len + 0.02);
      t += len + 0.04 + Math.random() * 0.06;
    }
  }
}

export const ambience = new Ambience();
