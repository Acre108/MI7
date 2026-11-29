// Windows that let the outside in (items with `window` set; see shared/windows.ts).
//
// The glass shows a little painted view in layers: clouds, far hills or the sea, a row of
// trees, a foreground meadow. Each layer sits at its own depth behind the glass and slides
// against the frame as the camera turns, so the view has real depth from both of the
// angles a back wall is seen at. It sits under the live sky: grey weather greys it,
// rain runs down the glass, snow falls outside and settles on the hills.
//
// Daylight falls through the panes as a bright patch on the floor, split by the glazing
// bars, over a soft cool glow. In sunshine a faint shaft with drifting dust joins the
// window to its patch. Cloud and fog dim the sun and leave only the soft glow. The patch
// stays when the wall drops to a stub (it's on the floor, so it reads from all four
// views); the shaft hides with its window. World.updateWallVisibility does that.

import * as THREE from 'three';
import { FURNITURE } from '../../../shared/catalogue';
import type { FurnitureDef } from '../../../shared/types';
import type { WeatherFx } from '../../../shared/weather';
import { windowPane, type WindowPane, type WindowView } from '../../../shared/windows';

// ---------------------------------------------------------------- shared weather state

/** Read by every window. Colours are sRGB; the shader converts to linear at the end. */
const U = {
  uTime: { value: 0 },
  uSkyTop: { value: new THREE.Vector3(0.66, 0.84, 0.94) },
  uSkyBottom: { value: new THREE.Vector3(1.0, 0.9, 0.79) },
  uCloud: { value: 0 },
  uRain: { value: 0 },
  uSnowFall: { value: 0 },
  uSnowCover: { value: 0 },
  uFog: { value: 0 },
  uDay: { value: 1 },
  uGold: { value: 0 },
};

/** How clear the sky is (0 overcast, 1 clear), whatever the hour. Lamps scale daylight by it. */
let clearSky = 1;
export function windowClearSky() { return clearSky; }
/** How much direct sun comes through the glass: clear sky in daytime. */
let sun = 1;

const srgb = { r: 0, g: 0, b: 0 };
/** Called every frame by the WeatherView, indoors or out. */
export function setWindowWeather(top: THREE.Color, bottom: THREE.Color, fx: WeatherFx, snowCover: number, look: { day: number; gold: number }, t: number, dt: number) {
  top.getRGB(srgb, THREE.SRGBColorSpace); U.uSkyTop.value.set(srgb.r, srgb.g, srgb.b);
  bottom.getRGB(srgb, THREE.SRGBColorSpace); U.uSkyBottom.value.set(srgb.r, srgb.g, srgb.b);
  const k = Math.min(1, dt * 2);
  U.uTime.value = t;
  U.uCloud.value += (fx.cloud - U.uCloud.value) * k;
  U.uRain.value += (fx.rain - U.uRain.value) * k;
  U.uSnowFall.value += (fx.snow - U.uSnowFall.value) * k;
  U.uSnowCover.value = snowCover;
  U.uFog.value += (fx.fog - U.uFog.value) * k;
  U.uDay.value = look.day;
  U.uGold.value = look.gold;
  const want = (1 - 0.85 * fx.cloud) * (1 - 0.7 * fx.fog) * (1 - 0.3 * Math.min(1, fx.rain));
  clearSky += (want - clearSky) * k;
  // The sun comes in low and golden at either end of the day, and not at all at night.
  sun = clearSky * look.day * look.day;
  for (const m of patchMats.values()) {
    m.opacity = 0.34 * sun;
    m.color.copy(SUN_NOON).lerp(SUN_GOLD, look.gold);
  }
  glowMat.opacity = (0.16 + 0.04 * (1 - clearSky)) * (0.15 + 0.85 * look.day);
  beamMat.uniforms.uBeam.value = 0.075 * sun;
  moteMat.opacity = 0.5 * sun;
}

const SUN_NOON = new THREE.Color('#ffd9a3');
const SUN_GOLD = new THREE.Color('#ffa86b');

// ---------------------------------------------------------------- the view

/** '#rrggbb' as a GLSL sRGB vec3. */
const c = (hex: string) => `vec3(${[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(', ')})`;

const VERT = /* glsl */`
varying vec2 vUv;
varying vec3 vView;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  // Towards the viewer, in the window's own frame (+z out of the glass into the room).
  vec3 toCam = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - world.xyz);
  vView = normalize(transpose(mat3(modelMatrix)) * toCam);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAG = /* glsl */`
uniform float uTime, uCloud, uRain, uSnowFall, uSnowCover, uFog, uDay, uGold;
uniform vec3 uSkyTop, uSkyBottom;
uniform vec2 uSize;
varying vec2 vUv;
varying vec3 vView;

float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1) * 0.3 + noise(p * 4.3) * 0.15; }

vec2 P;      // point on the glass, in metres from its centre
vec2 slide;  // how far a layer one metre behind the glass shifts for this view
vec2 at(float depth) { return P - slide * depth; }

vec3 haze(vec3 col, float depth) {
  vec3 air = mix(uSkyBottom, vec3(0.93, 0.94, 0.95), uFog);
  return mix(col, air, clamp(depth * 0.1 + uFog * (0.3 + depth * 0.25), 0.0, 0.94));
}
vec3 snowy(vec3 col, float amount) { return mix(col, vec3(0.95, 0.97, 1.0), clamp(amount * uSnowCover, 0.0, 1.0)); }
// Grey weather takes the colour out of the land; dusk warms it and night turns it blue.
vec3 dull(vec3 col) {
  col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))), 0.35 * uCloud) * (1.0 - 0.18 * uCloud);
  col = mix(col, col * vec3(1.15, 0.95, 0.78), uGold * 0.5 * (1.0 - uCloud));
  return mix(col * vec3(0.26, 0.3, 0.46), col, uDay);
}

vec3 sky(vec2 p) {
  vec3 col = mix(uSkyBottom, uSkyTop, smoothstep(-0.5, 0.8, p.y));
  // Stars on a clear night.
  vec2 sq = p * 38.0, sf = fract(sq) - 0.5;
  float starry = (1.0 - uDay) * (1.0 - uDay) * max(0.0, 1.0 - uCloud * 1.2 - uFog);
  col += step(0.985, h2(floor(sq))) * smoothstep(0.18, 0.04, length(sf)) * 0.8 * starry;
  float cover = 0.2 + 0.68 * uCloud;
  float n = fbm(vec2(p.x * 1.6 + uTime * 0.02, p.y * 4.2));
  float cl = smoothstep(1.0 - cover, 1.18 - cover, n) * smoothstep(-0.3, 0.15, p.y);
  vec3 cloudCol = mix(vec3(1.0, 0.99, 0.97), vec3(0.7, 0.73, 0.78), clamp(uCloud * 0.8 + uRain * 0.4, 0.0, 1.0));
  cloudCol = mix(cloudCol * vec3(0.3, 0.32, 0.45), mix(cloudCol, vec3(1.0, 0.8, 0.68), uGold * 0.5), uDay);
  return mix(col, cloudCol, cl * 0.85);
}

#ifdef VIEW_WOODS
vec3 view() {
  vec3 col = sky(at(3.0));
  // Far hills, blue with distance.
  vec2 p = at(1.6);
  float hill = -0.02 + 0.08 * sin(p.x * 1.4 + 1.3) + 0.045 * sin(p.x * 3.1 + 0.4);
  if (p.y < hill) col = haze(snowy(dull(mix(${c('#8fae9a')}, ${c('#a9c3a2')}, smoothstep(hill - 0.25, hill, p.y))), 0.9), 1.6);
  // A meadow with a row of pines.
  p = at(0.7);
  float ground = -0.24 + 0.035 * sin(p.x * 2.3);
  if (p.y < ground) col = haze(snowy(dull(${c('#a3c47c')}), 1.0), 0.7);
  float cell = floor(p.x / 0.26);
  for (int i = -1; i <= 1; i++) {
    float k = cell + float(i);
    if (h1(k + 3.0) < 0.2) continue; // gaps in the row
    float cx = (k + 0.5 + (h1(k) - 0.5) * 0.5) * 0.26;
    float th = 0.26 + 0.22 * h1(k + 7.0);
    float yy = p.y - (ground - 0.02 - 0.03 * h1(k + 5.0));
    if (yy < 0.0 || yy > th) continue;
    // Tiered sides, like boughs.
    float halfW = (th - yy) * 0.34 * (0.9 + 0.2 * fract(yy * 9.0 + h1(k)));
    float dx = p.x - cx;
    if (abs(dx) < halfW) {
      vec3 pine = ${c('#4f8064')} * (0.85 + 0.2 * h1(k + 1.0)) * (dx < 0.0 ? 1.08 : 0.92);
      col = haze(snowy(dull(pine), 0.65), 0.7);
    }
  }
  // Foreground meadow, with flowers when it isn't snowy.
  p = at(0.22);
  float near = -0.42 + 0.03 * sin(p.x * 4.0 + 2.0) + 0.018 * sin(p.x * 11.0);
  if (p.y < near) {
    vec3 g = mix(${c('#78a95c')}, ${c('#93c06d')}, smoothstep(near - 0.3, near, p.y));
    vec2 q = p * vec2(18.0, 22.0), f = fract(q) - 0.5;
    float r = h2(floor(q));
    if (r > 0.8 && length(f) < 0.22 && uSnowCover < 0.5) g = r > 0.9 ? ${c('#f2bcc4')} : ${c('#f6e7a0')};
    col = haze(snowy(dull(g), 1.0), 0.2);
  }
  return col;
}
#endif

#ifdef VIEW_SEA
vec3 view() {
  vec3 col = sky(at(3.0));
  const float horizon = -0.1;
  vec2 p = at(2.2);
  // An island far off, with a lighthouse.
  float ix = mod(p.x + 1.4, 4.0) - 2.0;
  float isl = horizon + 0.075 * exp(-ix * ix * 9.0);
  if (p.y >= horizon && p.y < isl) col = haze(snowy(dull(${c('#86a882')}), 0.8), 2.2);
  if (abs(ix - 0.12) < 0.018 && p.y >= horizon && p.y < horizon + 0.17) {
    vec3 tower = fract((p.y - horizon) * 22.0) < 0.5 ? ${c('#fbf7f1')} : ${c('#e07a6a')};
    col = haze(dull(tower), 2.0);
  }
  // A little boat crossing, very slowly.
  vec2 b = at(1.8);
  float bx = mod(uTime * 0.025 + 1.0, 5.0) - 2.5;
  float bdx = b.x - bx, by = b.y - horizon;
  if (by < -0.012 && by > -0.032 && abs(bdx) < 0.055 - (-0.012 - by) * 0.8) col = haze(dull(${c('#8b6a55')}), 1.8);
  if (by >= -0.012 && by < 0.07 && bdx > -0.005 && bdx < (0.07 - by) * 0.55) col = haze(dull(${c('#fbf7f1')}), 1.8);
  // The sea: lighter at the horizon, nearer water slides less.
  if (p.y < horizon) {
    float d = clamp((horizon - p.y) / 0.6, 0.0, 1.0);
    vec2 s = at(mix(2.2, 0.5, d));
    vec3 sea = mix(${c('#a8d2dc')}, ${c('#5c9db3')}, d);
    sea = mix(sea, uSkyBottom, 0.3 * (1.0 - d));
    float w = sin(s.y * (110.0 - 70.0 * d) + sin(s.x * 3.0 + uTime * 0.6) * 1.5 + uTime * 0.8);
    sea += smoothstep(0.82, 1.0, w) * 0.07 * (1.0 - 0.6 * uCloud);
    float glint = h2(floor(vec2(s.x * 40.0, s.y * 70.0)) + floor(uTime * 2.0));
    sea += step(0.986, glint) * 0.35 * (1.0 - uCloud) * (1.0 - 0.5 * d);
    col = haze(dull(sea), 2.0 - 1.6 * d);
  }
  return col;
}
#endif

// A lit window after dark: warm, and left out of the night's blue.
vec3 lamplit(vec3 day, float on) { return mix(dull(day), ${c('#ffc77d')}, on * (1.0 - uDay)); }

#ifdef VIEW_STREET
vec3 view() {
  vec3 col = sky(at(3.0));
  // The row across the street: brick and render fronts of varying height, each with a
  // grid of windows, some lit after dark, and chimney stacks along the roofline.
  vec2 p = at(1.4);
  float bw = 0.95;
  float b = floor(p.x / bw), bx = fract(p.x / bw);
  float roof = 0.3 + 0.08 * h1(b + 4.0);
  bool stack = bx > 0.66 && bx < 0.76 && p.y < roof + 0.07;
  if (p.y < roof || stack) {
    vec3 front = mix(${c('#c98a6a')}, ${c('#efdcc4')}, step(0.55, h1(b))) * (0.9 + 0.15 * h1(b + 2.0));
    vec3 fac = dull(front);
    if (stack) fac = dull(front * 0.8);
    else if (p.y > roof - 0.035) fac = snowy(dull(${c('#efe6d6')}), 1.0); // the cornice
    else {
      vec2 g = vec2(p.x / 0.19, (p.y + 0.6) / 0.24);
      vec2 cell = floor(g), f = fract(g);
      if (f.x > 0.22 && f.x < 0.78 && f.y > 0.2 && f.y < 0.82) {
        // Glass: the sky's colour by day, a warm lamp in some at night.
        float on = step(0.55, h2(cell + b * 7.0));
        vec3 glass = mix(${c('#5c6e7c')}, uSkyBottom, 0.35);
        fac = lamplit(glass, on);
      }
      if (f.y < 0.2 && f.y > 0.12 && f.x > 0.15 && f.x < 0.85) fac = snowy(dull(${c('#f2ece2')}), 0.8); // sills
    }
    col = haze(fac, 1.4);
  }
  // The pavement opposite and the street in front.
  p = at(0.6);
  if (p.y < -0.3) col = haze(snowy(dull(${c('#b9b2a8')}), 0.9), 0.6);
  if (p.y < -0.38) col = haze(snowy(dull(${c('#8c8a88')}), 0.7), 0.5);
  // A street lamp, near, lit after dark.
  p = at(0.35);
  float lx = mod(p.x + 0.7, 2.4) - 1.2;
  if (abs(lx) < 0.012 && p.y < 0.12) col = dull(${c('#4a4f52')});
  if (length(vec2(lx, p.y - 0.14)) < 0.035) col = lamplit(${c('#e8e2d0')}, 1.0);
  return col;
}
#endif

#ifdef VIEW_GARDENS
vec3 view() {
  vec3 col = sky(at(3.0));
  // The next row's backs beyond the gardens: gabled roofs, chimneys and a few windows.
  vec2 p = at(2.0);
  float bw = 1.15;
  float b = floor(p.x / bw), bx = fract(p.x / bw);
  float eaves = 0.06 + 0.04 * h1(b);
  float ridge = eaves + 0.16 - abs(bx - 0.5) * 0.3;
  if (p.y < ridge) col = haze(snowy(dull(${c('#7c6f6a')}), 1.0), 2.0);
  if (bx > 0.2 && bx < 0.28 && p.y < ridge + 0.08 && p.y > eaves) col = haze(dull(${c('#a8664e')}), 2.0);
  if (p.y < eaves) {
    vec3 back = dull(mix(${c('#d7a98a')}, ${c('#e9dcc8')}, step(0.5, h1(b + 9.0))));
    vec2 g = vec2(p.x / 0.28, (p.y + 0.6) / 0.22), f = fract(g);
    if (f.x > 0.3 && f.x < 0.7 && f.y > 0.3 && f.y < 0.8) back = lamplit(mix(${c('#5c6e7c')}, uSkyBottom, 0.3), step(0.6, h2(floor(g) + b)));
    col = haze(back, 2.0);
  }
  // Trees in the gardens between.
  p = at(1.0);
  float tc = floor(p.x / 0.7);
  vec2 tp = vec2(p.x - (tc + 0.5 + (h1(tc) - 0.5) * 0.4) * 0.7, p.y + 0.05 - 0.1 * h1(tc + 3.0));
  float crown = 0.16 + 0.07 * h1(tc + 6.0) + 0.03 * fbm(tp * 18.0);
  if (h1(tc + 1.0) > 0.35) {
    if (length(tp * vec2(1.0, 1.15)) < crown) col = haze(snowy(dull(${c('#6f9a5c')} * (0.85 + 0.25 * fbm(tp * 12.0))), 0.6), 1.0);
    if (abs(tp.x) < 0.018 && tp.y < -crown * 0.6 && tp.y > -0.4) col = haze(dull(${c('#7a5b44')}), 1.0);
  }
  // The fence along the bottom of your own garden, and the lawn in front of it.
  p = at(0.4);
  float fence = -0.2;
  if (p.y < fence) {
    float board = fract(p.x / 0.09);
    vec3 wood = ${c('#a8865f')} * (board < 0.1 ? 0.75 : 0.95 + 0.1 * h1(floor(p.x / 0.09)));
    col = haze(snowy(dull(wood), p.y > fence - 0.02 ? 1.0 : 0.2), 0.4);
  }
  p = at(0.2);
  if (p.y < -0.36) col = haze(snowy(dull(mix(${c('#7fae62')}, ${c('#93c06d')}, fbm(p * 8.0))), 1.0), 0.2);
  return col;
}
#endif

void main() {
  P = (vUv - 0.5) * uSize;
  float vz = max(vView.z, 0.3);
  // Sideways the layers slide fully; up and down only a touch, since the camera's
  // height never changes.
  slide = vec2(vView.x / vz, clamp(vView.y / vz - 0.8, -0.5, 0.5) * 0.4);
  vec3 col = view();
  float lit = mix(0.4, 1.0, uDay); // snow, rain and sheen dim after dark

  // Snow falling outside, in two depths.
  if (uSnowFall > 0.01) for (int i = 0; i < 2; i++) {
    float layer = float(i);
    vec2 q = at(0.35 + layer * 0.5) * (10.0 + layer * 6.0);
    q.y += uTime * (1.3 + layer * 0.5);
    q.x += sin(q.y * 0.7 + layer * 3.0) * 0.35;
    vec2 cell = floor(q), f = fract(q) - 0.5 - (vec2(h2(cell + 3.1), h2(cell + 5.7)) - 0.5) * 0.5;
    if (h2(cell + layer * 17.0) < uSnowFall * 0.65) col = mix(col, vec3(lit), smoothstep(0.2, 0.08, length(f)) * 0.9);
  }

  if (uRain > 0.01) {
    // Rain falling outside.
    vec2 q = at(0.5) * vec2(34.0, 2.5);
    q.y += uTime * 9.0; q.x += q.y * 0.06;
    float lane = abs(fract(q.x) - 0.5);
    if (h2(floor(q)) < uRain * 0.45) col = mix(col, vec3(0.86, 0.9, 0.95) * lit, step(lane, 0.05) * smoothstep(0.0, 0.4, fract(q.y)) * 0.35);
    // Beads on the glass, and drops running down it.
    vec2 g = P * vec2(12.0, 5.0);
    float colm = floor(g.x);
    g.y += uTime * (0.25 + h1(colm) * 0.45) + h1(colm + 2.0) * 10.0;
    vec2 f = fract(g) - 0.5;
    if (h2(vec2(colm, floor(g.y))) < uRain * 0.5) {
      float drop = smoothstep(0.2, 0.1, length(f * vec2(1.0, 2.4)));
      float trail = step(abs(f.x), 0.05) * step(0.0, f.y) * (1.0 - f.y * 2.0) * 0.5;
      col = mix(col, col * 0.75 + 0.25 * lit, max(drop, trail) * 0.8);
    }
    vec2 bq = P * 24.0, bf = fract(bq) - 0.5;
    if (h2(floor(bq) + 9.0) < uRain * 0.3) col = mix(col, col * 0.7 + 0.3 * lit, smoothstep(0.22, 0.1, length(bf)) * 0.7);
  }

  // The glass itself: two soft diagonal sheens and a little shade inside the frame.
  float diag = vUv.x + vUv.y * 0.6;
  col += (smoothstep(0.07, 0.0, abs(diag - 0.5)) * 0.07 + smoothstep(0.03, 0.0, abs(diag - 0.66)) * 0.05) * lit;
  #ifdef ROUND
  float edge = (0.5 - length(vUv - 0.5)) * uSize.x;
  #else
  vec2 e = min(vUv, 1.0 - vUv) * uSize;
  float edge = min(e.x, e.y);
  #endif
  col *= mix(0.8, 1.0, smoothstep(0.0, 0.07, edge));

  gl_FragColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(2.2)), 1.0);
  #include <colorspace_fragment>
}`;

const viewMats = new Map<string, THREE.ShaderMaterial>();
function viewMaterial(view: WindowView, pane: WindowPane) {
  const key = `${view}|${pane.w}|${pane.h}|${pane.round}`;
  let m = viewMats.get(key);
  if (!m) {
    m = new THREE.ShaderMaterial({
      uniforms: { ...U, uSize: { value: new THREE.Vector2(pane.w, pane.h) } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      defines: { [`VIEW_${view.toUpperCase()}`]: '', ...(pane.round ? { ROUND: '' } : {}) },
      // The view is painted already lit; tone mapping would only grey it.
      toneMapped: false,
    });
    viewMats.set(key, m);
  }
  return m;
}

/** The glass with its view, standing in for the window's glowing part. A built-in window
 *  passes the view its side of the home looks onto; otherwise the window's own. */
export function buildWindowPane(def: FurnitureDef, view?: WindowView): THREE.Mesh | null {
  const pane = windowPane(def);
  if (!pane || !def.window) return null;
  const geo = pane.round ? new THREE.CircleGeometry(pane.w / 2, 40) : new THREE.PlaneGeometry(pane.w, pane.h);
  const mesh = new THREE.Mesh(geo, viewMaterial(view ?? def.window.view, pane));
  mesh.position.set(pane.x, pane.y, pane.z + 0.002);
  mesh.name = 'window-view';
  return mesh;
}

// ---------------------------------------------------------------- daylight

/** Sunlight comes down at this angle, a little from one side. */
const SUN_TAN = Math.tan(THREE.MathUtils.degToRad(52));
const SUN_SIDE = 0.28;
const FLOOR_Y = 0.04; // just above rugs, so the light falls on them too
const MOTES = 14;

/** Sunlit panes on the floor, softened at the edges. */
const patchMats = new Map<string, THREE.MeshBasicMaterial>();
function patchMaterial(panes: [number, number], round: boolean) {
  const key = `${panes.join('x')}|${round}`;
  let m = patchMats.get(key);
  if (m) return m;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const x = canvas.getContext('2d')!;
  x.filter = 'blur(3px)';
  x.fillStyle = '#fff';
  const pad = 8, bar = 7;
  if (round) {
    x.beginPath(); x.arc(size / 2, size / 2, size / 2 - pad, 0, Math.PI * 2); x.fill();
  } else {
    const [cols, rows] = panes;
    const pw = (size - pad * 2 - bar * (cols - 1)) / cols, ph = (size - pad * 2 - bar * (rows - 1)) / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) x.fillRect(pad + i * (pw + bar), pad + j * (ph + bar), pw, ph);
  }
  const map = new THREE.CanvasTexture(canvas);
  m = new THREE.MeshBasicMaterial({ color: SUN_NOON, alphaMap: map, transparent: true, opacity: 0.34 * sun, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
  patchMats.set(key, m);
  return m;
}

/** A round pool that fades all the way out, with no plateau to show an edge. */
function poolTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const x = canvas.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#fff'); g.addColorStop(0.3, '#999'); g.addColorStop(0.65, '#2a2a2a'); g.addColorStop(1, '#000');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/** Cool, soft skylight that pools at the foot of every window, whatever the weather. */
const glowMat = new THREE.MeshBasicMaterial({ color: '#dce9ff', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });

/** The shaft of light: brightest at the glass, gone by the floor, soft at its sides. */
const beamMat = new THREE.ShaderMaterial({
  uniforms: { uBeam: { value: 0.075 } },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform float uBeam;
    varying vec2 vUv;
    void main() {
      float a = uBeam * pow(1.0 - vUv.y, 1.4) * smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x);
      gl_FragColor = vec4(vec3(1.0, 0.9, 0.72) * a, 1.0);
    }`,
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
});

const moteMat = new THREE.PointsMaterial({
  color: '#fff2d6', size: 3, sizeAttenuation: false, transparent: true, opacity: 0.75,
  depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
});

/** Placeholder meshes for a window's light; `fitWindowLight` shapes them once the
 *  window's height on the wall is known. `wallLight` hides with the wall. */
export function addWindowLight(g: THREE.Group, def: FurnitureDef) {
  const pane = windowPane(def);
  if (!pane || !def.window) return;
  if (!glowMat.alphaMap) { glowMat.alphaMap = poolTexture(); glowMat.needsUpdate = true; }
  const patch = new THREE.Mesh(new THREE.BufferGeometry(), patchMaterial(def.window.panes, pane.round));
  const glow = new THREE.Mesh(new THREE.BufferGeometry(), glowMat);
  const beam = new THREE.Mesh(new THREE.BufferGeometry(), beamMat);
  const motes = new THREE.Points(new THREE.BufferGeometry(), moteMat);
  patch.name = 'window-patch'; glow.name = 'window-glow'; beam.name = 'window-beam'; motes.name = 'window-motes';
  for (const o of [patch, glow]) o.userData.floorLight = true;
  for (const o of [patch, glow, beam, motes]) {
    o.userData.noPick = true;
    o.userData.ownedGeometry = true;
    o.renderOrder = 2;
    o.frustumCulled = false;
    g.add(o);
  }
  g.userData.floorLight = true;
  moteMat.size = 2.2 * Math.min(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, 2);
}

type V3 = [number, number, number];
type UV = [number, number];

/** A floor quad (corners: near-left, near-right, far-left, far-right) cut to lo ≤ x ≤ hi,
 *  as a triangle fan. UVs are carried along the cut. */
function clippedQuad(corners: V3[], uvs: UV[], lo: number, hi: number) {
  let poly = [0, 1, 3, 2].map((i) => ({ p: corners[i], uv: uvs[i] })); // walk the outline
  const cut = (keep: (x: number) => boolean, edge: number) => {
    const out: typeof poly = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const ina = keep(a.p[0]), inb = keep(b.p[0]);
      if (ina) out.push(a);
      if (ina !== inb) {
        const t = (edge - a.p[0]) / (b.p[0] - a.p[0]);
        out.push({ p: a.p.map((v, k) => v + (b.p[k] - v) * t) as V3, uv: a.uv.map((v, k) => v + (b.uv[k] - v) * t) as UV });
      }
    });
    poly = out;
  };
  cut((x) => x >= lo, lo);
  cut((x) => x <= hi, hi);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(poly.flatMap((v) => v.p), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(poly.flatMap((v) => v.uv), 2));
  const idx: number[] = [];
  for (let i = 1; i < poly.length - 1; i++) idx.push(0, i, i + 1);
  geo.setIndex(idx);
  return geo;
}

/** Shape a window's light for its slot: `slotY` is the height of the item's base on the
 *  wall, so the floor is at -slotY in the item's frame. `lo` and `hi` are where the wall
 *  ends on either side, along the wall in the same frame; floor light is cut there. */
export function fitWindowLight(obj: THREE.Object3D, slotY: number, lo = -Infinity, hi = Infinity) {
  if (!obj.userData.floorLight) return;
  const def = FURNITURE[obj.name];
  const pane = def && windowPane(def);
  if (!pane) return;
  const floor = -slotY + FLOOR_Y;
  const x0 = pane.x - pane.w / 2, x1 = pane.x + pane.w / 2;
  const y0 = pane.y - pane.h / 2, y1 = pane.y + pane.h / 2;
  const z = pane.z + 0.01;
  /** Where the ray through (x, y) on the glass meets the floor. */
  const land = (px: number, py: number): [number, number, number] => {
    const run = (slotY + py) / SUN_TAN;
    return [px + run * SUN_SIDE, floor, z + run];
  };
  const glass = (px: number, py: number): [number, number, number] => [px, py, z];
  // Corners in order: bottom-left, bottom-right, top-left, top-right of the glass.
  const W = [glass(x0, y0), glass(x1, y0), glass(x0, y1), glass(x1, y1)];
  const F = [land(x0, y0), land(x1, y0), land(x0, y1), land(x1, y1)];

  const swap = (name: string, geo: THREE.BufferGeometry) => {
    const o = obj.getObjectByName(name) as THREE.Mesh | undefined;
    if (!o) return;
    o.geometry.dispose();
    o.geometry = geo;
  };

  // Floor light stops where the wall does: at the corner, or at the room's open edge.
  swap('window-patch', clippedQuad(F, [[0, 0], [1, 0], [0, 1], [1, 1]], lo, hi));
  // The soft glow: the near half of a round pool, brightest against the wall.
  const gw = pane.w * 1.7, gd = Math.max(1.3, F[2][2] + 0.3), gy = floor - 0.005;
  swap('window-glow', clippedQuad([[pane.x - gw / 2, gy, 0.02], [pane.x + gw / 2, gy, 0.02], [pane.x - gw / 2, gy, gd], [pane.x + gw / 2, gy, gd]],
    [[0, 0.5], [1, 0.5], [0, 0], [1, 0]], lo, hi));

  // The shaft: four sides joining the glass to its patch. v runs from the glass (0) to the floor (1).
  const sides: [number, number][] = [[0, 2], [1, 3], [0, 1], [2, 3]];
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  sides.forEach(([a, b], i) => {
    pos.push(...W[a], ...W[b], ...F[a], ...F[b]);
    uv.push(0, 0, 1, 0, 0, 1, 1, 1);
    const o = i * 4;
    idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
  });
  const beam = new THREE.BufferGeometry();
  beam.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  beam.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  beam.setIndex(idx);
  swap('window-beam', beam);

  // Dust drifting in the shaft: each mote has a fixed spot across it and bobs along it.
  const seeds = Array.from({ length: MOTES }, (_, i) => [((i * 0.618) % 1), ((i * 0.381 + 0.2) % 1), ((i * 0.27 + 0.1) % 1), i * 1.7]);
  const positions = new Float32Array(MOTES * 3);
  const motesGeo = new THREE.BufferGeometry();
  motesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  swap('window-motes', motesGeo);
  const lerp3 = (p: number[], q: number[], t: number) => p.map((v, i) => v + (q[i] - v) * t);
  obj.userData.animateFurniture = (time: number) => {
    if (sun < 0.05) return;
    seeds.forEach(([a, b, c0, ph], i) => {
      const along = 0.15 + 0.6 * ((c0 + time * 0.012 + Math.sin(time * 0.3 + ph) * 0.04) % 1);
      const sa = a + Math.sin(time * 0.4 + ph) * 0.05, sb = b + Math.cos(time * 0.35 + ph) * 0.05;
      const onGlass = [x0 + (x1 - x0) * sa, y0 + (y1 - y0) * sb, z];
      const onFloor = land(onGlass[0], onGlass[1]);
      positions.set(lerp3(onGlass, onFloor, along), i * 3);
    });
    motesGeo.attributes.position.needsUpdate = true;
  };
}
