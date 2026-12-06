// Visual checks: render a fixed set of views (tests/visual/views.mjs), held still (`&still`,
// client/src/still.ts), and compare each with its approved copy in tests/visual/baseline/.
//
//   npm run visual -- --all           render every view and compare
//   npm run visual -- court-0 rooftop only these views (names or prefixes)
//   npm run visual -- --update --all  approve all reviewed pictures from the last run
//   npm run visual -- --update court  approve only these
//
// It starts its own Vite dev server and a headless Edge or Chrome (set VISUAL_BROWSER to a
// browser's path to choose), drawing with the software renderer so pictures match from run to
// run. It writes each picture, a diff of anything that changed, and a report to open in a
// browser, tests/visual/out/report.html, which doubles as a contact sheet of every view.
// Exits 1 if any view changed or has no baseline yet.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import WebSocket from 'ws';
import { createServer } from 'vite';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'tests', 'visual');
const BASE = join(DIR, 'baseline');
const OUT = join(DIR, 'out');
const WIDTH = 1000, HEIGHT = 680;
/** A pixel counts as changed when a channel moves by more than this (of 255). */
const PIXEL_TOLERANCE = 24;
/** A view counts as changed when more than this share of its pixels did. */
const VIEW_TOLERANCE = 0.0005;
const VIEW_TIMEOUT_MS = 180_000;

const args = process.argv.slice(2);
const update = args.includes('--update');
const wanted = args.filter((a) => !a.startsWith('--'));
if (!wanted.length && !args.includes('--all')) {
  console.log('Choose a view, for example npm run visual -- court-0. Use npm run visual -- --all for the full sweep.');
  process.exit(0);
}
const { VIEWS } = await import(pathToFileURL(join(DIR, 'views.mjs')).href);
const views = wanted.length ? VIEWS.filter((v) => wanted.some((w) => v.name === w || v.name.startsWith(w))) : VIEWS;
if (!views.length) { console.error(`No views match ${wanted.join(', ')}. The views are in tests/visual/views.mjs.`); process.exit(2); }
mkdirSync(BASE, { recursive: true });
mkdirSync(OUT, { recursive: true });

// --update with nothing rendered this run approves the last run's pictures.
if (update) {
  let n = 0;
  for (const v of views) {
    const from = join(OUT, `${v.name}.png`);
    if (!existsSync(from)) continue;
    copyFileSync(from, join(BASE, `${v.name}.png`));
    n++;
  }
  console.log(`Approved ${n} view${n === 1 ? '' : 's'} from the last run (tests/visual/out → baseline).`);
  if (n < views.length) console.log(`${views.length - n} had no picture: run npm run visual first.`);
  process.exit(0);
}

// ------------------------------------------------------------------ browser

function findBrowser() {
  const env = process.env.VISUAL_BROWSER;
  if (env) return env;
  const candidates = process.platform === 'win32' ? [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ] : process.platform === 'darwin' ? [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ] : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'];
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error('No Edge or Chrome found. Set VISUAL_BROWSER to a Chromium browser’s path.');
  return found;
}

/** A small DevTools protocol client over one WebSocket. */
function devtools(url) {
  const ws = new WebSocket(url, { perMessageDeflate: false, maxPayload: 256 * 1024 * 1024 });
  let id = 0;
  const pending = new Map();
  ws.on('message', (data) => {
    const msg = JSON.parse(data.toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
    }
  });
  const open = new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  return {
    open,
    send: (method, params = {}) => new Promise((resolve, reject) => {
      const n = ++id;
      pending.set(n, { resolve, reject });
      ws.send(JSON.stringify({ id: n, method, params }));
    }),
    close: () => ws.close(),
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch() {
  const profile = mkdtempSync(join(tmpdir(), 'pebble-visual-'));
  const proc = spawn(findBrowser(), [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox',
    '--hide-scrollbars', '--mute-audio', '--no-first-run', '--no-default-browser-check',
    `--window-size=${WIDTH},${HEIGHT}`, 'about:blank',
  ], { stdio: 'ignore' });
  // The browser writes the port it chose to DevToolsActivePort in its profile.
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !existsSync(portFile); i++) await sleep(100);
  if (!existsSync(portFile)) throw new Error('The browser didn’t start.');
  await sleep(200);
  const port = readFileSync(portFile, 'utf8').split('\n')[0].trim();
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const page = devtools(target.webSocketDebuggerUrl);
  await page.open;
  await page.send('Page.enable');
  await page.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  return {
    page,
    close: async () => {
      page.close();
      proc.kill();
      await sleep(500);
      try { rmSync(profile, { recursive: true, force: true }); } catch { /* still locked: the OS tidies temp */ }
    },
  };
}

async function evaluate(page, expression) {
  const r = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}

/** Open a view held still, wait for its picture to be final, and capture the scene alone. */
async function render(page, origin, view) {
  await page.send('Page.navigate', { url: `${origin}/?showroom&still&${view.query}` });
  const start = Date.now();
  for (;;) {
    await sleep(500);
    const state = await evaluate(page, 'document.documentElement.dataset.still ?? ""').catch(() => '');
    if (state === 'ready') break;
    if (Date.now() - start > VIEW_TIMEOUT_MS) throw new Error(`${view.name} didn’t settle within ${VIEW_TIMEOUT_MS / 1000}s.`);
  }
  // Only the scene: the showroom's cards and the debug button change for their own reasons.
  await evaluate(page, `(() => { const s = document.createElement('style');
    s.textContent = 'body * { visibility: hidden !important } canvas { visibility: visible !important }';
    document.head.append(s); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); })()`);
  const shot = await page.send('Page.captureScreenshot', { format: 'png' });
  return Buffer.from(shot.data, 'base64');
}

/** Compare two pictures in the browser (it decodes PNGs for us) and draw the difference:
 *  the approved picture faded, with every changed pixel in red. */
async function compare(page, a, b) {
  await page.send('Page.navigate', { url: 'about:blank' });
  await sleep(100);
  const src = (buf) => `data:image/png;base64,${buf.toString('base64')}`;
  return evaluate(page, `(async () => {
    const load = (s) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = s; });
    const [a, b] = await Promise.all([load(${JSON.stringify(src(a))}), load(${JSON.stringify(src(b))})]);
    if (a.width !== b.width || a.height !== b.height) return { sizeChanged: true, share: 1, diff: null };
    const pixels = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
    const pa = pixels(a), pb = pixels(b), out = new ImageData(a.width, a.height);
    let changed = 0;
    for (let i = 0; i < pa.data.length; i += 4) {
      const d = Math.max(Math.abs(pa.data[i] - pb.data[i]), Math.abs(pa.data[i + 1] - pb.data[i + 1]), Math.abs(pa.data[i + 2] - pb.data[i + 2]));
      if (d > ${PIXEL_TOLERANCE}) { changed++; out.data.set([230, 30, 60, 255], i); }
      else { const g = (pa.data[i] + pa.data[i + 1] + pa.data[i + 2]) / 3; out.data.set([g, g, g, 70], i); }
    }
    const c = document.createElement('canvas'); c.width = a.width; c.height = a.height;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    const layer = document.createElement('canvas'); layer.width = a.width; layer.height = a.height;
    layer.getContext('2d').putImageData(out, 0, 0); x.drawImage(layer, 0, 0);
    return { share: changed / (a.width * a.height), diff: changed ? c.toDataURL('image/png').split(',')[1] : null };
  })()`);
}

// ------------------------------------------------------------------ run

const server = await createServer({ configFile: join(ROOT, 'vite.config.ts'), logLevel: 'error', server: { port: 0, strictPort: false, hmr: false } });
await server.listen();
const origin = (server.resolvedUrls?.local[0] ?? 'http://localhost:5173/').replace(/\/$/, '');
const browser = await launch();
const results = [];
const started = Date.now();
try {
  for (const view of views) {
    const t0 = Date.now();
    process.stdout.write(`${view.name.padEnd(22)} `);
    let status, share = 0, error;
    try {
      const png = await render(browser.page, origin, view);
      writeFileSync(join(OUT, `${view.name}.png`), png);
      const basePath = join(BASE, `${view.name}.png`);
      rmSync(join(OUT, `${view.name}.diff.png`), { force: true });
      if (!existsSync(basePath)) status = 'new';
      else {
        const c = await compare(browser.page, readFileSync(basePath), png);
        share = c.share;
        if (c.diff) writeFileSync(join(OUT, `${view.name}.diff.png`), Buffer.from(c.diff, 'base64'));
        status = c.sizeChanged || share > VIEW_TOLERANCE ? 'changed' : 'same';
      }
    } catch (e) { status = 'error'; error = e.message; }
    results.push({ ...view, status, share, error });
    const label = { same: 'same', changed: `CHANGED (${(share * 100).toFixed(2)}% of pixels)`, new: 'NEW: no baseline yet', error: `ERROR: ${error}` }[status];
    console.log(`${label}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
} finally {
  await browser.close();
  await server.close();
}

// The report: every view, its approved copy and the difference, side by side.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rel = (name) => `${name}?t=${started}`;
const order = { error: 0, changed: 1, new: 2, same: 3 };
const rows = [...results].sort((a, b) => order[a.status] - order[b.status]).map((r) => `
  <section class="${r.status}">
    <h2>${esc(r.name)} <span>${esc(r.status === 'changed' ? `changed: ${(r.share * 100).toFixed(2)}% of pixels` : r.status === 'error' ? r.error : r.status)}</span></h2>
    <p><code>/?showroom&amp;still&amp;${esc(r.query)}</code>${r.note ? ` · ${esc(r.note)}` : ''}</p>
    <div class="row">
      ${r.status !== 'error' ? `<figure><img src="${rel(`${r.name}.png`)}"><figcaption>This run</figcaption></figure>` : ''}
      ${r.status === 'changed' || r.status === 'error' ? `<figure><img src="../baseline/${rel(`${r.name}.png`)}" onerror="this.parentNode.remove()"><figcaption>Approved</figcaption></figure>` : ''}
      ${r.status === 'changed' ? `<figure><img src="${rel(`${r.name}.diff.png`)}"><figcaption>What changed</figcaption></figure>` : ''}
    </div>
  </section>`).join('');
const count = (s) => results.filter((r) => r.status === s).length;
writeFileSync(join(OUT, 'report.html'), `<!DOCTYPE html><meta charset="utf-8"><title>Visual checks</title>
<style>
  body { font: 15px/1.4 system-ui, sans-serif; margin: 24px; background: #f6f1ea; color: #2b2330; }
  h1 { font-size: 22px; } h2 { font-size: 17px; margin: 0 0 2px; } h2 span { font-weight: 400; color: #6b5f70; }
  section { background: #fff; border-radius: 10px; padding: 14px 16px; margin: 0 0 16px; border-left: 6px solid #9aa79a; }
  section.changed { border-color: #c8324d; } section.new { border-color: #c98a2b; } section.error { border-color: #6a1b2a; }
  .row { display: flex; gap: 12px; flex-wrap: wrap; } figure { margin: 0; flex: 1 1 300px; max-width: 640px; }
  img { width: 100%; border-radius: 6px; display: block; } figcaption { color: #6b5f70; font-size: 13px; }
  p { margin: 0 0 8px; color: #6b5f70; } code { font-size: 13px; }
  .same .row figure { max-width: 420px; }
</style>
<h1>Visual checks</h1>
<p>${count('changed')} changed, ${count('new')} new, ${count('error')} failed, ${count('same')} the same. Approve what you see with <code>npm run visual -- --update</code> (or name the views).</p>
${rows}`);

const bad = results.filter((r) => r.status !== 'same');
console.log(`\n${results.length - bad.length} of ${results.length} the same, in ${((Date.now() - started) / 1000).toFixed(0)}s. Report: ${join(OUT, 'report.html')}`);
if (bad.length) console.log(`To approve: npm run visual -- --update ${bad.filter((r) => r.status !== 'error').map((r) => r.name).join(' ')}`);
process.exit(bad.length ? 1 : 0);
