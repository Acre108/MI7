import { ART_DISPLAY, ART_LIMIT, ART_PALETTE, ART_SIZE, type ArtKind, type PixelArt } from '../../../shared/creative';
import { app } from '../app';
import { net } from '../net';
import { hiddenArt, paintPixels } from '../render/pixelArt';
import { state } from '../state';
import { btn, confirmBox, h, modal, toast } from './dom';

type Tool = 'Pencil' | 'Line' | 'Fill' | 'Eyedropper' | 'Eraser';
const BRUSH_SIZES = [1, 2, 3] as const;
type Cell = [number, number];

function drawLine(from: Cell, to: Cell, plot: (x: number, y: number) => void) {
  let [x, y] = from;
  const dx = Math.abs(to[0] - x), dy = -Math.abs(to[1] - y);
  const sx = x < to[0] ? 1 : -1, sy = y < to[1] ? 1 : -1;
  let error = dx + dy;
  while (true) {
    plot(x, y);
    if (x === to[0] && y === to[1]) return;
    const e = 2 * error;
    if (e >= dy) { error += dy; x += sx; }
    if (e <= dx) { error += dx; y += sy; }
  }
}

const errorToast = (error: Error) => toast(error.message, 'warn');

export function openPixelPaint(displayUid?: string) {
  if (!state.isOwner || state.shape?.outdoor) return;
  const room = state.room!;
  const body = h('div', { class: 'stack creative-panel' }, 'Loading designs…');
  const dialog = modal('Pixel Paint', body, { wide: true, onClose: () => { offRoom(); offLayout(); closeEditor?.(); } });
  const offRoom = state.on('room', () => dialog.close());
  // A layout broadcast redraws the room from the real layout, so an open "Try in room" preview has to be laid over it again.
  const offLayout = state.on('layout', () => layoutChanged?.());
  let closeEditor: (() => void) | undefined;
  let layoutChanged: (() => void) | undefined;
  let designs: PixelArt[] = [];
  let modalClosed = false;

  async function library() {
    closeEditor = undefined;
    layoutChanged = undefined;
    try {
      designs = await net.request('paint.list', {});
      if (!dialog.el.isConnected) return;
      const target = [...room.layout.items, ...room.layout.wallItems].find(item => item.uid === displayUid);
      const kinds = (Object.keys(ART_SIZE) as ArtKind[]).filter(kind => !target || target.def === ART_DISPLAY[kind]);
      body.replaceChildren(h('div', { class: 'row wrap' },
        ...kinds.map(kind => btn(kind === 'picture' ? 'New picture' : 'New pattern', () => editor(kind), 'primary', { disabled: designs.length >= ART_LIMIT })),
        btn('Get free frame and rug', async () => {
          try { state.setProfile(await net.request('paint.supplies', {})); toast('Your Pixel Frame and Pixel Rug are in Decorate.'); }
          catch (error) { errorToast(error as Error); }
        }, 'ghost')));
      if (target?.art) body.append(btn('Clear display', async () => {
        try { await net.request('paint.display', { roomId: room.id, uid: target.uid, id: null }); dialog.close(); }
        catch (error) { errorToast(error as Error); }
      }, 'small ghost'));
      body.append(h('h3', null, 'My designs'), h('div', { class: 'pixel-library' },
        ...designs.filter(art => kinds.includes(art.kind)).map(art => {
          const canvas = h('canvas', { class: 'pixel-sample', 'aria-hidden': true });
          paintPixels(canvas, art, art.kind === 'pattern' ? 3 : 1);
          return btn([canvas, h('span', null, art.title)], () => editor(art.kind, art), 'pixel-design');
        })));
    } catch (error) {
      body.replaceChildren(h('p', null, (error as Error).message), btn('Retry', () => void library()));
    }
  }

  function editor(kind: ArtKind, design?: PixelArt) {
    modalClosed = false;
    const size = ART_SIZE[kind];
    let saved = design;
    let pixels = (design?.pixels ?? '0'.repeat(size ** 2)).split('');
    let tool: Tool = 'Pencil';
    let colour = 1;
    /** Pencil, Line and Eraser paint a square this many pixels across. */
    let brush = 1;
    let cursor: Cell = [0, 0];
    let keyboardLine: Cell | undefined;
    let stroke: { pointer: number; from: Cell; last: Cell; before: string } | undefined;
    let zoom = false;
    let timer: ReturnType<typeof setTimeout>;
    let pending = Promise.resolve<PixelArt | undefined>(saved);
    let saveFailed = false;
    /** Edits the server doesn't have yet. Cleared only by a save that holds exactly what's on screen. */
    let dirty = false;
    let previewing = false;
    const undo: string[] = [], redo: string[] = [];
    const defaultTitle = `${kind === 'picture' ? 'Picture' : 'Pattern'} ${designs.filter(art => art.kind === kind).length + 1}`;
    const title = h('input', { maxLength: 48, value: design?.title ?? defaultTitle });
    const status = h('span', { class: 'muted-text', role: 'status' });
    const canvas = h('canvas', { class: 'pixel-grid', tabIndex: 0, 'aria-label': 'Drawing grid. Use arrows to move and Space to draw.' });
    const preview = h('canvas', { class: 'pixel-sample', role: 'img', 'aria-label': kind === 'pattern' ? 'Repeating tile preview' : 'Picture preview' });
    const cursorEl = h('span', { class: 'pixel-cursor', 'aria-hidden': true });
    const grid = h('div', { class: 'pixel-grid-wrap', style: { '--pixel-step': `${100 / size}%` } }, canvas, cursorEl);
    const targets = [...room.layout.wallItems, ...room.layout.items].filter(item => item.def === ART_DISPLAY[kind]);
    const target = targets.find(item => item.uid === displayUid) ?? targets[0];
    const data = () => pixels.join('');
    // A brush square starts this far up and left of the pointer, so odd sizes centre on it.
    const brushStart = (v: number) => v - Math.floor((brush - 1) / 2);
    const set = (x: number, y: number) => {
      const value = (tool === 'Eraser' ? 0 : colour).toString(16);
      for (let py = Math.max(0, brushStart(y)); py < Math.min(size, brushStart(y) + brush); py++) {
        for (let px = Math.max(0, brushStart(x)); px < Math.min(size, brushStart(x) + brush); px++) pixels[py * size + px] = value;
      }
    };

    function restoreRoom() {
      if (previewing && state.room?.id === room.id) app.world?.setLayout(state.room.layout);
      previewing = false;
      dialog.el.classList.remove('art-preview');
    }

    /** Lay the current drawing over the room's latest layout. Returns false if the display has gone. */
    function showPreview() {
      if (!target || state.room?.id !== room.id) return false;
      const layout = structuredClone(state.room.layout);
      const item = [...layout.wallItems, ...layout.items].find(item => item.uid === target.uid);
      if (!item) return false;
      item.art = { kind, pixels: data(), title: title.value, version: 1, id: 'preview', revision: String(Date.now()) };
      app.world?.setLayout(layout);
      return true;
    }
    layoutChanged = () => { if (previewing && !showPreview()) restoreRoom(); };

    function refresh() {
      const art = { kind, pixels: data() };
      paintPixels(canvas, art);
      paintPixels(preview, art, kind === 'pattern' ? 3 : 1);
      // The keyboard cursor shows the brush's footprint, clipped to the grid.
      const reach = tool === 'Fill' || tool === 'Eyedropper' ? 1 : brush;
      const [left, top] = reach === 1 ? cursor : cursor.map(v => Math.max(0, brushStart(v)));
      const [right, bottom] = reach === 1 ? cursor.map(v => v + 1) : cursor.map(v => Math.min(size, brushStart(v) + brush));
      cursorEl.style.cssText = `left:${100 * left / size}%;top:${100 * top / size}%;width:${100 * (right - left) / size}%;height:${100 * (bottom - top) / size}%`;
      undoBtn.disabled = !undo.length;
      redoBtn.disabled = !redo.length;
      for (const b of tools.children) b.setAttribute('aria-pressed', String(b.textContent === tool));
      for (const [i, b] of Array.from(sizes.children).entries()) b.setAttribute('aria-pressed', String(BRUSH_SIZES[i] === brush));
      for (const [i, b] of Array.from(swatches.children).entries()) b.setAttribute('aria-pressed', String(i === colour));
    }

    function save(copy = false) {
      clearTimeout(timer);
      const snapshot = { kind, title: title.value, pixels: data() };
      const execute = async () => {
        const current = () => data() === snapshot.pixels && title.value === snapshot.title;
        if (!copy && saved?.pixels === snapshot.pixels && saved.title === snapshot.title) {
          if (current()) { dirty = false; status.textContent = 'Saved privately'; }
          return saved;
        }
        status.textContent = 'Saving…';
        try {
          saved = await net.request('paint.save', { ...snapshot, id: copy ? undefined : saved?.id, expected: copy ? undefined : saved?.revision });
          saveFailed = false;
          // Edits made while this save was in flight still need saving.
          if (current()) { dirty = false; status.textContent = 'Saved privately'; }
          else status.textContent = 'Unsaved changes';
          return saved;
        } catch (error) {
          saveFailed = true;
          status.textContent = (error as Error).message;
          if (modalClosed) errorToast(error as Error);
          return undefined;
        }
      };
      pending = pending.then(execute);
      return pending;
    }

    function queueSave() {
      clearTimeout(timer);
      dirty = true;
      status.textContent = 'Unsaved changes';
      timer = setTimeout(() => void save(), 450);
    }

    function commit(before: string) {
      if (before !== data()) {
        undo.push(before);
        if (undo.length > 80) undo.shift();
        redo.length = 0;
        queueSave();
      }
      refresh();
    }

    function tap([x, y]: Cell) {
      const index = y * size + x;
      const previous = pixels[index];
      if (tool === 'Eyedropper') { colour = parseInt(previous, 16); tool = 'Pencil'; return; }
      if (tool !== 'Fill') { set(x, y); return; }
      const replacement = colour.toString(16);
      if (previous === replacement) return;
      const queue = [index];
      pixels[index] = replacement;
      for (let i = 0; i < queue.length; i++) {
        const p = queue[i], col = p % size;
        for (const n of [col > 0 ? p - 1 : -1, col < size - 1 ? p + 1 : -1, p - size, p + size]) {
          if (pixels[n] !== previous) continue;
          pixels[n] = replacement;
          queue.push(n);
        }
      }
    }

    function at(e: PointerEvent): Cell {
      const r = canvas.getBoundingClientRect();
      const cell = (v: number) => Math.min(size - 1, Math.max(0, Math.floor(v * size)));
      return [cell((e.clientX - r.left) / r.width), cell((e.clientY - r.top) / r.height)];
    }
    canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0 || stroke) return;
      e.preventDefault();
      canvas.focus();
      cursor = at(e);
      const before = data();
      if (tool === 'Fill' || tool === 'Eyedropper') { tap(cursor); commit(before); return; }
      canvas.setPointerCapture(e.pointerId);
      stroke = { pointer: e.pointerId, from: cursor, last: cursor, before };
      set(...cursor);
      refresh();
    });
    function move(e: PointerEvent) {
      if (stroke?.pointer !== e.pointerId) return;
      cursor = at(e);
      if (tool === 'Line') pixels = stroke.before.split('');
      drawLine(tool === 'Line' ? stroke.from : stroke.last, cursor, set);
      stroke.last = cursor;
      refresh();
    }
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', e => {
      if (stroke?.pointer !== e.pointerId) return;
      move(e);
      const { before } = stroke;
      stroke = undefined;
      commit(before);
    });
    const cancelStroke = (e: PointerEvent) => {
      if (stroke?.pointer !== e.pointerId) return;
      pixels = stroke.before.split('');
      stroke = undefined;
      refresh();
    };
    canvas.addEventListener('pointercancel', cancelStroke);
    canvas.addEventListener('lostpointercapture', cancelStroke);
    canvas.addEventListener('keydown', e => {
      const keys: Record<string, Cell> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (keys[e.key]) {
        const [x, y] = keys[e.key];
        cursor = [Math.max(0, Math.min(size - 1, cursor[0] + x)), Math.max(0, Math.min(size - 1, cursor[1] + y))];
        refresh();
      } else if (e.key === ' ' && !e.repeat) {
        const before = data();
        if (tool !== 'Line') tap(cursor);
        else if (!keyboardLine) keyboardLine = cursor;
        else { drawLine(keyboardLine, cursor, set); keyboardLine = undefined; }
        commit(before);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    });

    function history(from: string[], to: string[]) {
      const previous = from.pop();
      if (!previous) return;
      to.push(data());
      pixels = previous.split('');
      keyboardLine = undefined;
      refresh();
      queueSave();
    }

    const undoBtn = btn('Undo', () => history(undo, redo), 'small');
    const redoBtn = btn('Redo', () => history(redo, undo), 'small');
    const tools = h('div', { class: 'row wrap' }, ...(['Pencil', 'Line', 'Fill', 'Eyedropper', 'Eraser'] as const).map(t =>
      btn(t, () => { tool = t; keyboardLine = undefined; refresh(); }, 'small pixel-tool')));
    const swatches = h('div', { class: 'row wrap' }, ...ART_PALETTE.map(([name, hex], i) =>
      btn('', () => { colour = i; refresh(); }, 'pixel-swatch', { title: name, 'aria-label': name, style: { backgroundColor: hex } })));
    const sizes = h('div', { class: 'row wrap', role: 'group', 'aria-label': 'Brush size' }, ...BRUSH_SIZES.map(n =>
      btn(`${n}px`, () => { brush = n; refresh(); }, 'small pixel-size', { title: `${n}×${n} brush for Pencil, Line and Eraser` })));
    const back = async () => {
      // An untouched new design isn't worth a library slot. A typed title counts as a change.
      if (!saved && data() === '0'.repeat(size ** 2) && title.value === defaultTitle && !saveFailed && !undo.length) clearTimeout(timer);
      else if (!await save()) return;
      restoreRoom();
      await library();
    };
    title.addEventListener('input', queueSave);
    closeEditor = () => {
      modalClosed = true;
      restoreRoom();
      if (dirty) void save();
    };
    const actions = h('div', { class: 'row wrap' },
      btn('Save draft', () => void save(), 'small'),
      btn('Save as copy', () => void save(true), 'small'),
      btn('Delete design', () => confirmBox('Delete this design and clear it from any frame, rug or work stand using it?', 'Delete', async () => {
        clearTimeout(timer);
        await pending;
        if (saved) {
          try { await net.request('paint.delete', { id: saved.id, revision: saved.revision }); }
          catch (error) { errorToast(error as Error); return; }
        }
        restoreRoom();
        await library();
      }), 'small warn'));
    if (target) actions.prepend(
      btn('Try in room', () => {
        if (previewing) { restoreRoom(); return; }
        if (!showPreview()) return;
        previewing = true;
        dialog.el.classList.add('art-preview');
      }, 'small'),
      btn(target.art ? 'Update display' : 'Display', async () => {
        const art = await save();
        if (!art) return;
        try {
          restoreRoom();
          await net.request('paint.display', { roomId: room.id, uid: target.uid, id: art.id, revision: art.revision });
          dialog.close();
          toast('Design on display', 'good');
        } catch (error) { errorToast(error as Error); }
      }, 'small primary'));
    if (room.kind === 'apartment') actions.append(btn('Feature on my stand', async () => {
      const art = await save();
      if (!art) return;
      try {
        await net.request('work.feature', { roomId: room.id, id: art.id, revision: art.revision });
        toast('Design featured on your stand', 'good');
      } catch (error) { errorToast(error as Error); }
    }, 'small'));
    const place = async () => {
      const art = await save();
      if (!art) return;
      try {
        state.setProfile(await net.request('paint.supplies', {}));
        if (!state.profile?.inventory[ART_DISPLAY[kind]]) {
          toast('Your display is in another room. Store it there to move it here.', 'warn');
          return;
        }
        state.setMode('edit');
        app.ctrl.startPlacing(ART_DISPLAY[kind], { id: art.id, revision: art.revision });
        dialog.close();
      } catch (error) { errorToast(error as Error); }
    };
    if (!target) actions.prepend(btn(kind === 'picture' ? 'Place a frame' : 'Place a rug', () => void place(), 'small primary'));

    body.replaceChildren(
      h('div', { class: 'row wrap' }, btn('My designs', () => void back(), 'small ghost'), h('label', null, 'Title', title), status),
      tools, h('div', { class: 'row wrap' }, h('span', { class: 'muted-text' }, 'Brush'), sizes), swatches,
      h('div', { class: 'row wrap' }, undoBtn, redoBtn, btn('Zoom', () => { zoom = !zoom; grid.classList.toggle('zoomed', zoom); }, 'small')),
      actions, h('div', { class: 'pixel-workspace' }, grid, h('div', { class: 'stack' }, h('strong', null, kind === 'pattern' ? 'Repeat preview' : 'Picture preview'), preview)));
    refresh();
  }
  void library();
}

export function inspectPixelArt(uid: string, art: PixelArt) {
  const room = state.room;
  if (!room) return;
  const canvas = h('canvas', { class: 'pixel-sample', role: 'img', 'aria-label': art.title });
  paintPixels(canvas, art, art.kind === 'pattern' ? 3 : 1);
  const params = { roomId: room.id, uid, revision: art.revision };
  const body = h('div', { class: 'stack' }, canvas);
  const offRoom = state.on('room', () => dialog.close());
  const offLayout = state.on('layout', layout => {
    if (![...layout.items, ...layout.wallItems].some(item => item.uid === uid && item.art?.revision === art.revision)) dialog.close();
  });
  const dialog = modal(art.title, body, { onClose: () => { offRoom(); offLayout(); } });
  if (state.isOwner) return;
  body.append(h('div', { class: 'row wrap' },
    btn(hiddenArt.has(art.revision) ? 'Show in room' : 'Hide in room', () => {
      if (!hiddenArt.delete(art.revision)) hiddenArt.add(art.revision);
      if (state.room?.id === room.id) app.world?.setLayout(state.room.layout);
      dialog.close();
    }, 'small'),
    btn('Report artwork', () => confirmBox('Report this artwork for review?', 'Report', () => {
      net.request('paint.report', params).then(() => { toast('Artwork reported'); dialog.close(); }).catch(errorToast);
    }), 'small ghost')));
  void net.request('paint.canModerate', {}).then(allowed => {
    if (allowed) body.append(btn('Remove artwork', () => confirmBox('Remove this published revision?', 'Remove', () => {
      net.request('paint.moderate', params).then(() => dialog.close()).catch(errorToast);
    }), 'small warn'));
  }).catch(errorToast);
}
