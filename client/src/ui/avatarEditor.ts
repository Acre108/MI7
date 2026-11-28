// Avatar editor with a live, slowly turning 3D preview.

import * as THREE from 'three';
import { BODY_KINDS, BODY_SKINS, bodyOf, BOTTOM_STYLES, CLOTH_COLOURS, HAIR_COLOURS, HAIR_STYLES, hasHair, STYLE_LABELS, TOP_STYLES } from '../../../shared/avatar';
import type { AvatarLook, BodyKind } from '../../../shared/types';
import { avatarShapeForTraits } from '../../../shared/quizCombinations';
import { FINISH_LIST } from '../../../shared/finishes';
import { finishPicker } from './finishPicker';
import { BOTTOMS, canWear, FOOTWEAR, GARMENTS, GARMENT_FINISH_SLOTS, HATS, NECKWEAR, OUTFITS, TOPS, UMBRELLAS, umbrellaOf } from '../../../shared/clothing';
import { sfx } from '../audio';
import { net } from '../net';
import { AvatarModel } from '../render/avatar';
import { state } from '../state';
import { btn, h, modal, toast } from './dom';

export function openAvatarEditor(firstTime = false) {
  const look: AvatarLook = { ...state.profile!.avatar };
  const canvasHost = h('div', { class: 'avatar-preview' });
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(220, 260);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  canvasHost.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff6e8', '#d9bfa3', 2.2));
  const sun = new THREE.DirectionalLight('#fff0d6', 1.6);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  const cam = new THREE.OrthographicCamera(-0.75, 0.75, 1.0, -0.78, 0.1, 20);
  cam.position.set(0, 1.2, 5);
  cam.lookAt(0, 0.55, 0);
  const model = new AvatarModel(look, avatarShapeForTraits(state.profile?.traits));
  scene.add(model.root);
  const clock = new THREE.Clock();
  let wavedOnce = false;
  /** Picking an umbrella opens it in the preview for a few seconds, framed to fit. */
  let showUmbrellaUntil = 0;
  renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();
    model.root.rotation.y = Math.sin(clock.elapsedTime * 0.6) * 0.6;
    if (!wavedOnce && clock.elapsedTime > 0.6) { model.wave(); wavedOnce = true; }
    model.umbrellaWanted = clock.elapsedTime < showUmbrellaUntil;
    const top = THREE.MathUtils.lerp(1, 1.85, model.umbrellaOpen);
    if (Math.abs(top - cam.top) > 0.001) {
      // Keep the preview's shape: widen as much as it grows taller.
      const half = ((top + 0.78) * 1.5) / 1.78 / 2;
      Object.assign(cam, { top, left: -half, right: half });
      cam.updateProjectionMatrix();
    }
    model.update(dt, clock.elapsedTime);
    renderer.render(scene, cam);
  });

  const refresh = () => { model.setLook({ ...look }); draw(); };
  const opts = h('div', { class: 'stack avatar-opts' });
  const row = (label: string, items: HTMLElement[]) => h('div', { class: 'field' }, h('span', null, label), h('div', { class: 'row wrap tight' }, ...items));
  const swatches = (key: keyof AvatarLook, colours: string[]) => colours.map((c) => h('button', {
    class: `swatch-btn ${look[key] === c ? 'on' : ''}`, style: { background: c }, 'aria-label': c,
    onclick: () => { sfx.click(); (look as any)[key] = c; refresh(); },
  }));
  const chips = (key: keyof AvatarLook, values: string[]) => values.map((v) => h('button', {
    class: `chip-btn ${look[key] === v ? 'on' : ''}`, onclick: () => { sfx.click(); (look as any)[key] = v; refresh(); },
  }, STYLE_LABELS[v] ?? v));
  const garmentChip = (g: typeof GARMENTS[number]) => {
    const available = canWear(g, state.profile!.wardrobe ?? []);
    return h('button', {
      class: `chip-btn ${look[g.slot] === g.id ? 'on' : ''}`, disabled: !available,
      title: !available && g.availability !== 'free' ? g.availability.label : undefined,
      onclick: () => {
        sfx.click();
        if (g.slot === 'top' && g.id !== look.top) delete look.topReversed;
        Object.assign(look, { [g.slot]: g.id });
        refresh();
      },
    }, g.name, !available && g.availability !== 'free' ? ` · ${g.availability.label}` : '');
  };
  // Umbrellas: unset means the free Everyday Brolly, so it shows as chosen.
  const umbrellaChip = (g: typeof UMBRELLAS[number]) => {
    const available = canWear(g, state.profile!.wardrobe ?? []);
    const label = g.availability === 'free' ? undefined : g.availability.label;
    return h('button', {
      class: `chip-btn ${umbrellaOf(look)?.id === g.id ? 'on' : ''}`, disabled: !available,
      title: available ? g.desc : label,
      onclick: () => {
        sfx.click();
        if (g.availability === 'free') delete look.umbrella; else look.umbrella = g.id;
        showUmbrellaUntil = clock.elapsedTime + 3.5;
        refresh();
      },
    }, g.name, !available && label ? ` · ${label}` : '');
  };
  const fabricFinishes =FINISH_LIST.filter(f => state.profile!.finishes?.includes(f.id) && f.roles.includes('fabric'));
  const slotFinish = (slot: typeof GARMENT_FINISH_SLOTS[number], label: string) => {
    if (!look[slot] || !fabricFinishes.length) return [];
    const key = `${slot}Finish` as const;
    return [finishPicker(`${label} finish`, fabricFinishes, look[key], id => {
      if (id === null) delete look[key]; else look[key] = id;
      refresh();
    })!];
  };
  const optionalGarment = (slot: 'neck' | 'hat' | 'feet' | 'outfit', label: string) => h('button', {
    class: `chip-btn ${look[slot] ? '' : 'on'}`,
    onclick: () => {
      sfx.click();
      delete look[slot];
      if (slot !== 'hat') delete look[`${slot}Finish`];
      refresh();
    },
  }, label);
  const bodyChip = (b: BodyKind) => h('button', {
    class: `chip-btn ${bodyOf(look) === b ? 'on' : ''}`,
    onclick: () => {
      sfx.click();
      if (b === 'human') delete look.body; else look.body = b;
      // Each body has its own palette, so carry the skin across by position.
      const from = Math.max(0, Object.values(BODY_SKINS).map(s => s.indexOf(look.skin)).find(i => i >= 0) ?? 0);
      if (!BODY_SKINS[b].includes(look.skin)) look.skin = BODY_SKINS[b][from % BODY_SKINS[b].length];
      refresh();
    },
  }, STYLE_LABELS[b]);
  const draw = () => {
    const top = TOPS.find(g => g.id === look.top)!;
    opts.replaceChildren(
      row('Body', BODY_KINDS.map(bodyChip)),
      row(bodyOf(look) === 'robot' ? 'Plating' : 'Skin', swatches('skin', BODY_SKINS[bodyOf(look)])),
      ...(hasHair(look.body) ? [row('Hair', chips('hair', HAIR_STYLES)), row(bodyOf(look) === 'alien' ? 'Antennae' : '', swatches('hairColor', HAIR_COLOURS))] : []),
      row('Outfit', [optionalGarment('outfit', 'Separates'), ...OUTFITS.map(garmentChip)]), ...slotFinish('outfit', 'Outfit'),
      ...(!look.outfit ? [
        row('Top', TOPS.map(garmentChip)),
        ...('color' in top ? [] : [row('', swatches('topColor', CLOTH_COLOURS))]),
        ...('reverseColor' in top ? [h('button', {
          class: 'chip-btn', type: 'button', 'aria-pressed': String(!!look.topReversed),
          onclick: () => { sfx.click(); look.topReversed = !look.topReversed; refresh(); },
        }, look.topReversed ? 'Turn to sage' : 'Turn to coral')] : []),
        ...slotFinish('top', 'Top'),
        row('Bottoms', BOTTOMS.map(garmentChip)),
        ...('color' in BOTTOMS.find(g => g.id === look.bottom)! ? [] : [row('', swatches('bottomColor', CLOTH_COLOURS))]),
        ...slotFinish('bottom', 'Bottoms'),
        row('Hats', [optionalGarment('hat', 'None'), ...HATS.map(garmentChip)]),
      ] : []),
      row('Neckwear', [optionalGarment('neck', 'None'), ...NECKWEAR.map(garmentChip)]), ...slotFinish('neck', 'Neckwear'),
      row('Footwear', [optionalGarment('feet', 'Default shoes'), ...FOOTWEAR.map(garmentChip)]), ...slotFinish('feet', 'Footwear'),
      row('Umbrella', [h('button', { class: `chip-btn ${look.umbrella === 'none' ? 'on' : ''}`, title: 'Carry nothing, and get rained on', onclick: () => {
        sfx.click(); look.umbrella = 'none'; refresh();
      } }, 'None'), ...UMBRELLAS.map(umbrellaChip)]),
    );
  };
  draw();
  const body = h('div', { class: 'avatar-editor' },
    firstTime ? h('p', { class: 'muted-text full' }, 'Welcome to Pebble Court! Pick a look — you can change it any time from the shirt button.') : null,
    canvasHost, opts);
  const m = modal(firstTime ? 'Make yourself at home' : 'Your look', body, { wide: true, onClose: () => { renderer.setAnimationLoop(null); renderer.dispose(); } });
  body.append(h('div', { class: 'row end full' },
    btn('Surprise me', () => {
      const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
      const body = pick(BODY_KINDS);
      if (body === 'human') delete look.body; else look.body = body;
      delete look.outfit;
      delete look.outfitFinish;
      delete look.topReversed;
      Object.assign(look, { skin: pick(BODY_SKINS[body]), hair: pick(HAIR_STYLES), hairColor: pick(HAIR_COLOURS), top: pick(TOP_STYLES), topColor: pick(CLOTH_COLOURS), bottom: pick(BOTTOM_STYLES), bottomColor: pick(CLOTH_COLOURS) });
      refresh();
    }, 'ghost'),
    btn('Save look', async () => {
      try {
        await net.request('avatar.update', { avatar: look }); sfx.chime(); m.close();
        // Point new players at something to do next.
        if (firstTime) toast('Looking good! Try a personality quiz in Play to fill in your player card.', 'good');
      }
      catch (e) { toast((e as Error).message, 'warn'); }
    }, 'primary')));
}
