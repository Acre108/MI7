// Werewolf in the room: night falls for an evening game's night, players who've left stay as
// faint figures, and by day a token over each voter names their pick, with a count over
// anyone with votes. Labels face the camera, so they read from all four views. A chip on the
// room card opens the panel.

import type { WerewolfView } from '../../../shared/werewolf';
import { NOBODY, isPhalla } from '../../../shared/werewolf';
import { app } from '../app';
import { net } from '../net';
import { setGameNight } from '../render/daylight';
import { state } from '../state';
import { h } from '../ui/dom';
import { GAME_LAUNCHERS } from './registry';

export function werewolfStage(overlay: HTMLElement): HTMLElement {
  let view: WerewolfView | null = null;
  const chip = h('button', { class: 'chip-btn small room-link ww-chip', type: 'button', hidden: true, onclick: () => GAME_LAUNCHERS.werewolf(view?.id) });
  const tags = new Map<string, HTMLElement>();

  const label = (v: WerewolfView) => {
    const phase = v.phase === 'lobby' ? `${v.players.length} waiting` : v.phase === 'over' ? 'game over'
      : v.phase === 'night' ? (v.day === 0 ? 'first night' : `night ${v.day}`) : v.phase === 'lastWords' ? 'last words' : `day ${v.day}`;
    let left = '';
    if (v.deadline !== null && v.speed === 'evening' && v.phase !== 'lobby') {
      const s = Math.max(0, Math.ceil((v.deadline - Date.now() - app.serverOffset) / 1000));
      left = ` · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
    return `${isPhalla(v.setup) ? 'Phalla' : 'Werewolf'} · ${phase}${left}`;
  };

  const clearTags = () => { for (const el of tags.values()) el.remove(); tags.clear(); };
  const tag = (id: string, text: string, cls: string) => {
    const el = h('div', { class: `ww-tag ${cls}` }, text);
    overlay.append(el);
    tags.set(`${cls}:${id}`, el);
  };

  const apply = () => {
    const here = view && view.roomId === state.room?.id ? view : null;
    chip.hidden = !here;
    if (here) chip.textContent = label(here);
    app.world.setWerewolfNotice(!!here && here.phase !== 'over');
    setGameNight(!!here && here.speed === 'evening' && here.phase === 'night');
    app.world.setGhosts(new Set(here && here.phase !== 'lobby' ? here.players.filter(p => !p.alive).map(p => p.id) : []));
    clearTags();
    if (here?.phase !== 'day') return;
    const name = (id: string) => here.players.find(p => p.id === id)?.name ?? 'someone';
    const counts = new Map<string, number>();
    for (const [voter, target] of Object.entries(here.votes)) {
      tag(voter, target === NOBODY ? 'votes for nobody' : `votes ${name(target)}`, 'pick');
      counts.set(target, (counts.get(target) ?? 0) + 1);
    }
    for (const [target, n] of counts) if (target !== NOBODY) tag(target, `${n} vote${n > 1 ? 's' : ''}`, 'count');
  };

  const refresh = async () => {
    const id = state.werewolfHere;
    if (!id) { view = null; apply(); return; }
    try { view = await net.request('werewolf.view', { id }); } catch { view = null; }
    apply();
  };

  state.on('werewolfHere', () => void refresh());
  state.on('room', () => void refresh());
  state.on('werewolf', ev => {
    if (ev.roomId !== state.room?.id) return;
    if (ev.id !== state.werewolfHere) state.setWerewolfHere(ev.id); // a game was just hosted here
    else void refresh();
  });
  setInterval(() => { if (view && !chip.hidden) chip.textContent = label(view); }, 1000);

  app.world.onFrame.push(() => {
    for (const [key, el] of tags) {
      const id = key.slice(key.indexOf(':') + 1);
      const p = app.world.avatarScreen(id);
      if (!p) { el.style.display = 'none'; continue; }
      el.style.display = '';
      const lift = key.startsWith('count:') ? 48 : 30;
      el.style.transform = `translate(${p.x}px, ${p.y - lift}px) translate(-50%, -100%)`;
    }
  });
  return chip;
}
