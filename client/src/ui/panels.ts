// Side panels (directory, friends, guestbook) and the catalogue / play modals.

import { PETS } from '../../../shared/pets';
import { QUIZ_COMBINATIONS } from '../../../shared/quizCombinations';
import { FURNITURE, FURNITURE_SECTIONS, furnitureInSection, inSeason, MATERIALS, MATERIALS_LIST, nextSeasonLabel, THEMES } from '../../../shared/catalogue';
import { seasonAt } from '../../../shared/weather';
import { GUESTBOOK_MAX, type QuizResult } from '../../../shared/protocol';
import type { DirectoryEntry, FurnitureSectionId, GuestbookPost, QuizMeta, Reward, ThemeDef, UserProfile } from '../../../shared/types';
import { app } from '../app';
import { sfx } from '../audio';
import { GAME_LAUNCHERS } from '../games/registry';
import { MINIGAMES, minigameCard } from '../../../shared/minigames';
import { openQuiz } from '../games/quiz';
import { openPersona } from '../games/persona';
import { daysUntil, outcomeLabel, PERSONA_BY_ID, PERSONA_FIRST_REWARD, PERSONA_QUIZZES, personaRetakeAt } from '../../../shared/personality';
import { isNewCard, personaStatus, retakeReopened, sortPersonaIds } from '../../../shared/play';
import { GARMENTS, personaSource, prizeGarments, shopSource, UMBRELLAS } from '../../../shared/clothing';
import { FINISH_LIST } from '../../../shared/finishes';
import { currentAlerts, knowledgeQuizzes } from './playAlerts';
import { net } from '../net';
import { observeThumbnails, swatch, thumbInto } from '../render/thumbs';
import { state } from '../state';
import { btn, confirmBox, h, icon, modal, NO_AUTOFILL, timeAgo, toast } from './dom';
import { openReport } from './hud';

type PanelName = 'directory' | 'friends' | 'guestbook';
let host: HTMLElement | null = null;
let current: PanelName | null = null;
let cleanup: (() => void) | null = null;

function ensureHost() {
  if (!host) {
    host = h('aside', { class: 'card side-panel', 'aria-live': 'polite' });
    document.getElementById('hud')!.append(host);
  }
  return host;
}

export function togglePanel(name: PanelName) {
  if (current === name) return closePanel();
  openPanel(name);
}

export function closePanel() {
  cleanup?.(); cleanup = null;
  current = null;
  host?.classList.remove('open');
}

function openPanel(name: PanelName) {
  cleanup?.(); cleanup = null;
  const el = ensureHost();
  current = name;
  el.classList.add('open');
  const titles = { directory: 'Visit someone', friends: 'Friends', guestbook: 'Guestbook' };
  const body = h('div', { class: 'panel-body' });
  el.replaceChildren(h('div', { class: 'panel-head' }, h('h2', null, titles[name]), btn(icon('close', 18), closePanel, 'icon-btn ghost', { 'aria-label': 'Close' })), body);
  if (name === 'directory') cleanup = renderDirectory(body);
  if (name === 'friends') cleanup = renderFriends(body);
  if (name === 'guestbook') cleanup = renderGuestbook(body);
}

// ---------------------------------------------------------------- directory
const PUBLIC_BLURBS: Record<string, string> = {
  'court': 'The shared garden · everyone welcome',
  'willow-lane': 'Shops, market square and pond walk',
  'lantern-house': 'Hall, café, library and music room',
};

function renderDirectory(body: HTMLElement) {
  let entries: DirectoryEntry[] = [];
  let filter: 'all' | 'friends' | 'busy' = 'all';
  const search = h('input', { ...NO_AUTOFILL, name: 'apartment-search', placeholder: 'Search by name…', 'aria-label': 'Search apartments' }) as HTMLInputElement;
  const list = h('div', { class: 'list' });
  const tabs = h('div', { class: 'tabs' });
  const draw = () => {
    tabs.replaceChildren(...(['all', 'busy', 'friends'] as const).map((f) => h('button', { class: `tab ${f === filter ? 'on' : ''}`, onclick: () => { filter = f; draw(); } }, { all: 'Everyone', busy: 'Busy now', friends: 'Friends' }[f])));
    const q = search.value.trim().toLowerCase();
    const shown = entries.filter((e) => (filter === 'all' || (filter === 'friends' ? e.isFriend : e.occupants > 0))
      && (!q || e.name.toLowerCase().includes(q) || e.ownerName.toLowerCase().includes(q)));
    list.replaceChildren(...(shown.length ? shown.map((e) => {
      const here = state.room?.id === e.roomId;
      const mine = e.ownerId === state.you;
      return h('div', { class: 'list-row' },
        h('div', { class: 'grow' },
          h('div', { class: 'row tight' }, h('b', null, e.name),
            e.isFriend ? h('span', { class: 'chip small friend' }, 'Friend') : null,
            e.ownerId ? null : h('span', { class: 'chip small public' }, e.outdoor ? 'Outdoors' : 'Shared')),
          e.ownerId
            ? h('small', { class: 'muted-text' }, mine ? 'Your place' : `${e.ownerName}${e.ownerOnline ? ' · home' : ''}`, ' · ',
              e.access === 'open' ? 'Open' : e.access === 'friends' ? 'Friends only' : 'Locked')
            : h('small', { class: 'muted-text' }, PUBLIC_BLURBS[e.roomId] ?? 'A shared space · everyone welcome')),
        h('span', { class: `occ ${e.occupants ? 'busy' : ''}`, title: 'People inside' }, icon('users', 16), String(e.occupants)),
        here ? h('span', { class: 'chip small' }, 'Here') : btn('Visit', async () => { if (await app.goTo(e.roomId)) closePanel(); }, 'small primary', { disabled: e.access === 'locked' && !mine }));
    }) : [h('p', { class: 'empty' }, filter === 'friends' ? 'No friends’ apartments yet — add someone from their player card.' : 'Nobody matches that search.')]));
  };
  search.addEventListener('input', draw);
  search.addEventListener('keydown', (e) => e.stopPropagation());
  const load = () => net.request('room.directory', {}).then((d) => { entries = d; draw(); }).catch((e) => toast(e.message, 'warn'));
  body.append(search, tabs, list, btn('Refresh', load, 'small ghost'));
  load();
  const t = setInterval(load, 15000);
  return () => clearInterval(t);
}

// ---------------------------------------------------------------- friends
function renderFriends(body: HTMLElement) {
  const nameInput = h('input', { ...NO_AUTOFILL, name: 'friend-name', placeholder: 'Add a friend by name', maxLength: 16, 'aria-label': 'Friend name' }) as HTMLInputElement;
  nameInput.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') add(); });
  const list = h('div', { class: 'stack' });
  const add = async () => {
    const n = nameInput.value.trim();
    if (!n) return;
    try { const r = await net.request('friends.request', { username: n }); toast(r.message, 'good'); nameInput.value = ''; load(); }
    catch (e) { toast((e as Error).message, 'warn'); }
  };
  const load = async () => {
    try {
      const d = await net.request('friends.list', {});
      const badge = document.getElementById('friend-badge');
      if (badge) badge.textContent = d.incoming.length ? String(d.incoming.length) : '';
      const sections: HTMLElement[] = [];
      if (d.incoming.length) sections.push(h('div', { class: 'section' }, h('h3', null, 'Requests'), ...d.incoming.map((r) => h('div', { class: 'list-row' },
        h('b', { class: 'grow' }, r.username),
        btn('Accept', async () => { await net.request('friends.respond', { userId: r.userId, accept: true }); sfx.chime(); load(); }, 'small primary'),
        btn('Decline', async () => { await net.request('friends.respond', { userId: r.userId, accept: false }); load(); }, 'small ghost')))));
      sections.push(h('div', { class: 'section' }, h('h3', null, `Friends (${d.friends.length})`),
        ...(d.friends.length ? d.friends.map((f) => h('div', { class: 'list-row' },
          h('span', { class: `dot ${f.online ? 'on' : ''}`, title: f.online ? 'Online' : 'Away' }),
          h('div', { class: 'grow' }, h('b', null, f.username), h('small', { class: 'muted-text' }, f.online ? (f.roomName ? ` · in ${f.roomName}` : ' · online') : ' · away')),
          f.roomId && f.roomId !== state.room?.id ? btn('Join', async () => { if (await app.goTo(f.roomId!)) closePanel(); }, 'small primary') : null,
          btn(icon('close', 14), async () => { await net.request('friends.remove', { userId: f.userId }); load(); }, 'icon-btn ghost small', { title: 'Remove friend', 'aria-label': `Remove ${f.username}` })))
          : [h('p', { class: 'muted-text' }, 'No friends yet. Say hello to someone and add them!')])));
      if (d.outgoing.length) sections.push(h('div', { class: 'section' }, h('h3', null, 'Waiting for a reply'), ...d.outgoing.map((r) => h('div', { class: 'list-row' }, h('span', { class: 'grow' }, r.username),
        btn('Cancel', async () => { await net.request('friends.remove', { userId: r.userId }); load(); }, 'small ghost')))));
      if (state.blocked.size) sections.push(h('div', { class: 'section' }, h('h3', null, 'Blocked'), h('p', { class: 'muted-text' }, `${state.blocked.size} player${state.blocked.size > 1 ? 's' : ''} blocked. Unblock from their player card.`)));
      list.replaceChildren(...sections);
    } catch (e) { toast((e as Error).message, 'warn'); }
  };
  body.append(h('div', { class: 'row tight' }, nameInput, btn('Add', add, 'small primary')), list);
  load();
  return state.on('friends', load);
}

// ---------------------------------------------------------------- guestbook
const NOTE_COLOURS = ['#fff3c4', '#ffd9cf', '#d8efd0', '#d6e8f7', '#e8dcf5', '#fbe0e8'];

function renderGuestbook(body: HTMLElement) {
  const room = state.room!;
  let colour = NOTE_COLOURS[Math.floor(Math.random() * NOTE_COLOURS.length)];
  const board = h('div', { class: 'pinboard' });
  const text = h('textarea', { maxLength: GUESTBOOK_MAX, rows: 3, placeholder: state.isOwner ? 'Pin a note for your visitors…' : `Leave ${room.ownerName} a note…`, 'aria-label': 'Note' }) as HTMLTextAreaElement;
  text.addEventListener('keydown', (e) => e.stopPropagation());
  const counter = h('small', { class: 'muted-text' }, `0/${GUESTBOOK_MAX}`);
  text.addEventListener('input', () => { counter.textContent = `${text.value.length}/${GUESTBOOK_MAX}`; });
  const swatches = h('div', { class: 'row tight' }, ...NOTE_COLOURS.map((c) => h('button', {
    class: `note-colour ${c === colour ? 'on' : ''}`, style: { background: c }, 'aria-label': 'Note colour',
    onclick: (e: MouseEvent) => { colour = c; swatches.querySelectorAll('.note-colour').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); },
  })));
  const post = async () => {
    if (text.value.trim().length < 2) return;
    try { await net.request('guestbook.post', { roomId: room.id, text: text.value, colour }); text.value = ''; counter.textContent = `0/${GUESTBOOK_MAX}`; sfx.place(); }
    catch (e) { toast((e as Error).message, 'warn'); }
  };
  let posts: GuestbookPost[] = [];
  const draw = () => {
    board.replaceChildren(...(posts.length ? posts.map((p, i) => {
      const canDelete = state.isOwner || p.authorId === state.you;
      return h('div', { class: 'note', style: { background: p.colour, '--tilt': `${((i * 37) % 7) - 3}deg` } as any },
        h('span', { class: 'note-pin' }),
        h('p', null, p.text),
        h('div', { class: 'note-foot' }, h('b', null, p.authorName), h('small', null, timeAgo(p.createdAt)),
          p.authorId !== state.you ? h('button', { class: 'note-act', title: 'Report', 'aria-label': 'Report note', onclick: () => openReport(p.authorId, p.authorName, { id: `gb${p.id}`, userId: p.authorId, name: p.authorName, text: p.text, ts: p.createdAt }) }, icon('flag', 14)) : null,
          canDelete ? h('button', { class: 'note-act', title: 'Remove note', 'aria-label': 'Remove note', onclick: async () => {
            try { await net.request('guestbook.delete', { postId: p.id }); } catch (e) { toast((e as Error).message, 'warn'); }
          } }, icon('trash', 14)) : null));
    }) : [h('p', { class: 'empty' }, state.isOwner ? 'No notes yet. When friends visit, their notes appear here.' : 'No notes yet — be the first to say hello!')]));
  };
  net.request('guestbook.list', { roomId: room.id }).then((p) => { posts = p; draw(); }).catch((e) => toast(e.message, 'warn'));
  body.append(
    h('div', { class: 'compose' }, text, h('div', { class: 'row' }, swatches, counter, btn([icon('pin', 16), 'Pin it'], post, 'small primary'))),
    board);
  const off1 = state.on('guestbook', (ev) => {
    if (ev.kind === 'new' && ev.post.roomId === room.id && !state.blocked.has(ev.post.authorId)) { posts.unshift(ev.post); draw(); }
    if (ev.kind === 'deleted') { posts = posts.filter((p) => p.id !== ev.postId); draw(); }
  });
  const off2 = state.on('room', () => closePanel());
  return () => { off1(); off2(); };
}

// ---------------------------------------------------------------- catalogue
function catalogueThumb(id: string, small = false) {
  return h('img', { class: small ? 'thumb small' : 'thumb', alt: FURNITURE[id]?.name ?? PETS.get(id)?.name ?? id, dataset: { furniture: id } });
}

function setProgress(theme: ThemeDef, profile: UserProfile) {
  const have = theme.items.filter((id) => profile.collection.includes(id)).length;
  const bonus = FURNITURE[theme.bonus];
  const claimed = profile.bonuses.includes(theme.id);
  return h('div', { class: 'set-progress', style: { '--theme': theme.colour } },
    catalogueThumb(bonus.id, true),
    h('div', { class: 'grow' },
      h('b', null, `${theme.name} set — ${have}/${theme.items.length} collected`),
      h('small', { class: 'muted-text' }, claimed ? `Complete! You unlocked the ${bonus.name}.` : `${theme.blurb} Collect them all to unlock the ${bonus.name}.`),
      h('div', { class: 'bar' }, h('span', { style: { width: `${(have / theme.items.length) * 100}%` } }))));
}

export function openCatalogue(tab: FurnitureSectionId | 'pets' | 'materials' = 'cabin') {
  const body = h('div', { class: 'catalogue' });
  let active = tab;
  let stopThumbnails: (() => void) | undefined;
  const m = modal('Catalogue', body, { wide: true, onClose: () => { off(); stopThumbnails?.(); } });
  const draw = () => {
    stopThumbnails?.();
    const p = state.profile!;
    const tabs = h('div', { class: 'tabs big' },
      h('button', { class: `tab ${active === 'pets' ? 'on' : ''}`, onclick: () => { active = 'pets'; draw(); } }, 'Pets'),
      ...FURNITURE_SECTIONS.map((t) => h('button', { class: `tab ${active === t.id ? 'on' : ''}`, style: { '--theme': t.colour }, onclick: () => { sfx.click(); active = t.id; draw(); } }, t.name)),
      h('button', { class: `tab ${active === 'materials' ? 'on' : ''}`, onclick: () => { sfx.click(); active = 'materials'; draw(); } }, 'Floors & walls'));
    let content: HTMLElement;
    if (active === 'pets') {
      content = h('div', { class: 'grid shop-grid' }, ...Array.from(PETS.values(), pet =>
        h('div', { class: 'shop-card' }, catalogueThumb(pet.id), h('b', null, pet.name),
          h('small', { class: 'muted-text' }, pet.desc), buyButton(pet.id, 'pet', pet.price))));
    } else if (active === 'materials') {
      content = h('div', { class: 'grid shop-grid' }, ...MATERIALS_LIST.map((mat) => {
        const owned = p.materials.includes(mat.id);
        return h('div', { class: `shop-card ${owned ? 'owned' : ''}` },
          h('img', { class: 'swatch big', dataset: { material: mat.id }, alt: '' }),
          h('b', null, mat.name), h('small', { class: 'muted-text' }, `${mat.surface === 'floor' ? 'Floor' : 'Wall'} · ${THEMES.find((t) => t.id === mat.theme)!.name}`),
          owned ? h('span', { class: 'chip small friend' }, 'Owned')
            : mat.price === null ? h('span', { class: 'chip small earn' }, mat.source?.label ?? 'Earned')
              : buyButton(mat.id, 'material', mat.price));
      }));
    } else {
      const section = FURNITURE_SECTIONS.find((s) => s.id === active)!;
      // The block's season comes with the weather; the server checks it again on purchase.
      const season = state.weather?.season ?? seasonAt(Date.now());
      content = h('div', { class: 'stack' },
        section.set && setProgress(section.set, p),
        section.id === 'weather' && h('small', { class: 'muted-text' }, `Weather pieces are sold in their own season. It's ${season} in the Court.`),
        h('div', { class: 'grid shop-grid' }, ...furnitureInSection(section.id).map((f) => {
          const count = p.inventory[f.id] ?? 0;
          const everOwned = p.collection.includes(f.id);
          const action = f.price !== null
            ? inSeason(f, season) ? buyButton(f.id, 'item', f.price) : h('span', { class: 'chip small earn' }, nextSeasonLabel(f, season))
            : h('span', { class: `chip small earn ${everOwned ? 'got' : ''}` }, everOwned ? 'Collected' : f.source?.label ?? 'Earned');
          return h('div', { class: `shop-card ${everOwned ? 'collected' : ''}`, title: f.desc },
            catalogueThumb(f.id), h('b', null, f.name), h('small', { class: 'muted-text desc' }, f.desc),
            h('div', { class: 'row tight between' }, h('small', { class: 'muted-text' }, count ? `You have ${count}` : f.kind === 'wall' ? 'Wall item' : `${f.size[0]}×${f.size[1]}${f.small ? ' · fits on tables' : ''}`), action));
        })),
        // Umbrellas sold here go straight into the wardrobe.
        section.id === 'weather' && h('h3', null, 'Umbrellas'),
        section.id === 'weather' && h('div', { class: 'grid shop-grid' }, ...UMBRELLAS.flatMap((g) => {
          const sale = shopSource(g);
          if (!sale) return [];
          const owned = (p.wardrobe ?? []).includes(g.id);
          const action = owned ? h('span', { class: 'chip small friend' }, 'Owned')
            : inSeason(sale, season) ? buyButton(g.id, 'garment', sale.shop) : h('span', { class: 'chip small earn' }, nextSeasonLabel(sale, season));
          return [h('div', { class: `shop-card ${owned ? 'collected' : ''}`, title: g.desc },
            catalogueThumb(g.id), h('b', null, g.name), h('small', { class: 'muted-text desc' }, g.desc),
            h('div', { class: 'row tight between' }, h('small', { class: 'muted-text' }, 'Umbrella · wear it in Your look'), action))];
        })));
    }
    body.replaceChildren(tabs, content);
    stopThumbnails = observeThumbnails(m.el);
  };
  draw();
  const off = state.on('profile', draw);
}

function buyButton(id: string, kind: 'item' | 'material' | 'pet' | 'garment', price: number) {
  const afford = (state.profile?.tokens ?? 0) >= price;
  return btn([icon('pebble', 16), String(price)], async () => {
    try {
      await net.request('shop.buy', { id, kind });
      sfx.coin();
      if (kind === 'garment') { toast(`${GARMENTS.find((g) => g.id === id)!.name} is yours — wear it in Your look`, 'good'); return; }
      const name = kind === 'pet' ? PETS.get(id)!.name : kind === 'item' ? FURNITURE[id].name : MATERIALS[id].name;
      toast(`${name} is yours — find it in Decorate`, 'good');
    } catch (e) { toast((e as Error).message, 'warn'); }
  }, `small ${afford ? 'primary' : 'ghost'}`, { title: afford ? 'Buy' : 'Not enough pebbles yet — try a quiz or a game' });
}

// ---------------------------------------------------------------- play menu
export type PlayTab = 'personality' | 'games' | 'results';

/** Names of the keepsakes a player holds from one personality quiz. */
function heldKeepsakes(quizId: string): string[] {
  const p = state.profile!;
  return [
    ...Object.values(FURNITURE).filter((f) => f.source?.type === 'persona' && f.source.id === quizId && p.collection.includes(f.id)).map((f) => f.name),
    ...GARMENTS.filter((g) => personaSource(g)?.quizId === quizId && (p.wardrobe ?? []).includes(g.id)).map((g) => g.name),
    ...FINISH_LIST.filter((f) => f.source.quizId === quizId && (p.finishes ?? []).includes(f.id)).map((f) => f.name),
  ];
}

const newChip = () => h('span', { class: 'chip small new-chip' }, 'New');

const quizPercent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });

function quizResultCard(result: QuizResult) {
  const personality = result.kind !== 'trivia';
  const value = result.kind === 'combination' ? result.outcome : result.kind === 'personality'
    ? outcomeLabel(result.quizId, result.outcome) : `${result.score} / ${result.questionCount}`;
  const { matchingPlayers, comparedPlayers } = result;
  const share = comparedPlayers ? matchingPlayers / comparedPlayers : 0;
  const percentage = share > 0 && share < .001 ? `<${quizPercent.format(.001)}` : quizPercent.format(share);
  const otherPlayers = comparedPlayers === 1 ? 'other player' : 'other players';
  return h('article', { class: 'play-card quiz-result-card', style: { '--theme': personality ? PERSONA_BY_ID[result.quizId]?.colour ?? '#c8b5e6' : '#86bccb' } as any },
    h('div', { class: 'play-kind' }, result.kind === 'combination' ? 'Combination unlocked' : personality ? 'Personality' : 'Trivia'),
    h('h3', null, result.title),
    h('div', { class: 'quiz-result-value' }, value),
    comparedPlayers ? h('div', { class: 'quiz-result-comparison' },
      h('strong', null, percentage),
      h('small', { class: 'muted-text' }, `${matchingPlayers} of ${comparedPlayers} ${otherPlayers} ${personality ? 'got this result' : 'got this score'}`))
      : h('small', { class: 'muted-text' }, 'No other results to compare yet.'));
}

/** The Play menu. With no tab given it opens the tab that has something new. Tabs switch in
 *  place; showing a tab marks its cards as seen, after drawing them so this visit still
 *  shows what was new. */
export function openPlay(tab?: PlayTab) {
  const alerts = currentAlerts();
  let on: PlayTab = tab ?? (alerts.personality.length && !alerts.games.length ? 'personality' : 'games');
  const intro = h('p', { class: 'muted-text' });
  const tabs = h('div', { class: 'tabs big', role: 'tablist' });
  const grid = h('div', { class: 'grid play-grid' });
  const body = h('div', { class: 'stack' }, tabs, intro, grid);
  let off = () => {};
  const m = modal('Play', body, { wide: true, onClose: () => off() });
  let drawn = 0; // Drop slow responses after the player switches tabs or closes Play.

  const drawTabs = () => {
    const a = currentAlerts();
    const tabBtn = (id: PlayTab, label: string, count: number) => h('button', {
      class: `tab ${on === id ? 'on' : ''}`, role: 'tab', 'aria-selected': String(on === id),
      onclick: () => { if (on === id) return; sfx.click(); on = id; draw(); },
    }, label, count ? h('span', { class: 'tab-count', 'aria-label': `${count} new` }, String(count)) : null);
    tabs.replaceChildren(
      tabBtn('games', 'Games & trivia', a.games.length),
      tabBtn('personality', 'Personality quizzes', a.personality.length),
      tabBtn('results', 'Quiz results', 0));
  };
  const markSeen = async (ids: string[]) => {
    if (!ids.length) return;
    try { await net.request('play.seen', { ids }); } catch { /* the badge simply stays */ }
  };

  const drawPersonality = () => {
    const p = state.profile!;
    const traits = p.traits ?? {}, takenAt = p.traitsTakenAt ?? {}, now = Date.now();
    const ids = PERSONA_QUIZZES.map((q) => q.id);
    const taken = ids.filter((id) => id in traits).length;
    intro.replaceChildren(h('b', null, `${taken} of ${ids.length} taken. `),
      'No right answers: your result goes on your player card. Each quiz can be retaken once a week.');
    grid.replaceChildren(...sortPersonaIds(ids, traits, takenAt, p.playSeen, now).map((id) => {
      const q = PERSONA_BY_ID[id];
      const have = traits[id];
      const status = personaStatus(id, traits, takenAt, p.playSeen, now);
      const begin = () => { m.close(); openPersona(q); };
      const retake = () => {
        const held = heldKeepsakes(id);
        if (!held.length) return begin();
        confirmBox(`If you get a different result, your ${held.join(' and ')} will be taken back, and furniture leaves your apartment. That result's keepsake, if it has one, takes its place.`, 'Retake', begin);
      };
      const action = status === 'locked'
        ? h('small', { class: 'muted-text' }, `Retake opens in ${daysUntil(personaRetakeAt(takenAt[id]), now)} day${daysUntil(personaRetakeAt(takenAt[id]), now) === 1 ? '' : 's'}`)
        : have ? btn('Retake', retake, 'ghost small') : btn('Start', begin, 'primary');
      return h('div', { class: 'play-card', style: { '--theme': q.colour } as any },
        h('div', { class: 'row between' },
          h('div', { class: 'play-kind' }, q.kind === 'birthday' ? 'Birthday · instant' : `Personality · ${q.questions.length} questions`),
          status === 'new' ? newChip() : retakeReopened(id, takenAt, p.playSeen, now) ? h('span', { class: 'chip small new-chip' }, 'Retake ready') : null),
        h('h3', null, q.title),
        h('p', null, q.blurb),
        h('small', { class: 'muted-text based-on' }, q.basedOn),
        h('div', { class: 'row between' },
          have ? h('span', { class: 'chip small friend result-chip' }, outcomeLabel(id, have)) : h('small', null, h('b', null, `+${PERSONA_FIRST_REWARD}`), ' first time'),
          action));
    }));
    markSeen(ids);
  };

  const drawGames = async () => {
    const mine = ++drawn;
    intro.textContent = 'Earn pebbles to spend in the catalogue. Perfect runs unlock items you can’t buy.';
    // Placeholder cards while the quiz list loads, so the tab never opens empty.
    grid.replaceChildren(...Array.from({ length: 4 }, () => h('div', { class: 'play-card skeleton', 'aria-hidden': 'true' })));
    let quizzes: QuizMeta[] = [];
    try { quizzes = await knowledgeQuizzes(); } catch (e) { toast((e as Error).message, 'warn'); }
    if (mine !== drawn || on !== 'games') return;
    const p = state.profile!;
    const rewardThumb = (id?: string, mat?: string) => {
      if (id) { const img = h('img', { class: 'thumb small' }) as HTMLImageElement; thumbInto(img, id); return img; }
      if (mat) return h('img', { class: 'swatch small', src: swatch(mat), alt: '' });
      return null;
    };
    const kindRow = (id: string, kind: string) => h('div', { class: 'row between' }, h('div', { class: 'play-kind' }, kind), isNewCard(p.playSeen, id) ? newChip() : null);
    const cards: { id: string; el: HTMLElement }[] = [
      // Minigame cards come from the shared listing, so their text follows the rules.
      ...MINIGAMES.filter((g) => GAME_LAUNCHERS[g.id]).map((g) => {
        const card = minigameCard(g);
        const prize = FURNITURE[g.prize]?.name ?? g.prize;
        return { id: g.id, el: h('div', { class: 'play-card game', style: { '--theme': g.colour } as any },
          kindRow(g.id, card.kind),
          h('h3', null, g.title),
          h('p', null, card.howTo),
          h('div', { class: 'row between' }, h('div', { class: 'row tight' }, rewardThumb(g.prize), h('small', null, p.collection.includes(g.prize) ? `${prize} collected` : `${prize} to win`)),
            btn('Play', () => { m.close(); GAME_LAUNCHERS[g.id](); }, 'primary'))) };
      }),
      ...quizzes.map((q) => {
        const theme = THEMES.find((t) => t.id === q.theme)!;
        // A quiz with no furniture or material prize may award a garment, such as an umbrella.
        const wear = !q.rewardItem && !q.rewardMaterial ? prizeGarments('quiz', q.id)[0] : undefined;
        const got = q.rewardItem ? p.collection.includes(q.rewardItem) : q.rewardMaterial ? p.materials.includes(q.rewardMaterial) : wear ? (p.wardrobe ?? []).includes(wear.id) : false;
        const prize = q.rewardItem ? FURNITURE[q.rewardItem]?.name : q.rewardMaterial ? MATERIALS[q.rewardMaterial]?.name : wear?.name ?? '';
        return { id: q.id, el: h('div', { class: 'play-card', style: { '--theme': theme.colour } as any },
          kindRow(q.id, `Quiz · ${q.questionCount} questions`),
          h('h3', null, q.title),
          h('p', null, q.blurb),
          h('div', { class: 'row between' }, h('div', { class: 'row tight' }, rewardThumb(q.rewardItem ?? wear?.id, q.rewardMaterial), h('small', null, prize ? (got ? `${prize} collected` : `${prize} to win`) : 'Pebbles for every score')),
            btn('Start', () => { m.close(); openQuiz(q); }, 'primary'))) };
      }),
    ];
    // New cards first; otherwise the listing's own order.
    const fresh = (id: string) => (isNewCard(p.playSeen, id) ? 0 : 1);
    grid.replaceChildren(...cards.map((c, i) => ({ ...c, i })).sort((a, b) => fresh(a.id) - fresh(b.id) || a.i - b.i).map((c) => c.el));
    markSeen(cards.map((c) => c.id));
  };

  const drawResults = async () => {
    const mine = ++drawn;
    intro.textContent = 'Your latest results. Personality comparisons use other players’ shared results. Trivia comparisons use scores from the same quiz length.';
    grid.replaceChildren(h('p', { class: 'muted-text', role: 'status' }, 'Loading your quiz results…'));
    try {
      const results = await net.request('quiz.results', {});
      if (mine !== drawn) return;
      const traits = new Map(results.flatMap(r => r.kind === 'personality' ? [[r.quizId, r.outcome] as const] : []));
      const combinations = QUIZ_COMBINATIONS.map(combo => {
        const result = results.find(r => r.kind === 'combination' && r.quizId === combo.id);
        const complete = combo.sources.filter(s => traits.has(s.quiz)).length;
        const card = result ? quizResultCard(result) : h('article', { class: 'play-card', style: { '--theme': '#c8b5e6' } as any },
          h('div', { class: 'play-kind' }, 'Locked combination'), h('h3', null, combo.title),
          h('strong', null, `${complete} of ${combo.sources.length} quizzes complete`));
        const keepsake = result && Object.values(FURNITURE).find(f => f.source?.type === 'combination'
          && f.source.id === combo.id && f.source.outcome === result.outcome);
        if (keepsake) card.append(h('small', null, `Furniture unlocked · ${keepsake.name}`));
        if (combo.id === 'kiki-bouba' && result) {
          card.append(h('small', null, result.outcome === 'Kiki'
            ? 'Your low-poly view has sharper edges and pointed details.'
            : 'Your classic view has softer corners and rounded rims.'));
        }
        card.append(h('small', { class: 'muted-text' }, 'Each result casts one vote. The majority decides.'),
          ...combo.sources.map(source => {
            const saved = traits.get(source.quiz);
            const title = PERSONA_BY_ID[source.quiz].title;
            return h('small', null, saved
              ? `${title} · ${outcomeLabel(source.quiz, saved)} → ${combo.outcomes[source.first(saved) ? 0 : 1]}`
              : btn(`Take ${title}`, () => { m.close(); openPersona(PERSONA_BY_ID[source.quiz]); }, 'small ghost'));
          }));
        return card;
      });
      grid.replaceChildren(...combinations, ...results.filter(r => r.kind !== 'combination').map(quizResultCard));
    } catch {
      if (mine !== drawn) return;
      grid.replaceChildren(h('div', { class: 'stack' }, h('p', { class: 'muted-text', role: 'status' }, 'Quiz results couldn’t load.'),
        btn('Try again', () => { void drawResults(); }, 'ghost small')));
    }
  };

  const draw = () => {
    drawTabs();
    if (on === 'personality') { drawn++; drawPersonality(); }
    else if (on === 'results') drawResults();
    else drawGames();
  };
  // Seen marks arrive as a profile update; refresh the tab counts then, not the cards.
  const unsubscribe = state.on('profile', drawTabs);
  off = () => { drawn++; unsubscribe(); };
  draw();
}

// ---------------------------------------------------------------- rewards
export function showReward(r: Reward, onClose?: () => void) {
  const items = [...r.items, ...r.bonusItems];
  const body = h('div', { class: 'reward' },
    h('div', { class: 'confetti' }, ...Array.from({ length: 18 }, (_, i) => h('i', { style: { '--i': String(i) } as any }))),
    h('p', { class: 'reward-label' }, r.label),
    h('div', { class: 'reward-pebbles' }, icon('pebble', 34), `+${r.tokens}`),
    r.multiplier < 1 ? h('small', { class: 'muted-text' }, `Reduced to ${Math.round(r.multiplier * 100)}% for replaying quickly — try something different for full rewards.`) : null,
    ...items.map((id) => {
      const img = h('img', { class: 'thumb' }) as HTMLImageElement;
      thumbInto(img, id);
      const bonus = r.bonusItems.includes(id);
      return h('div', { class: 'reward-item' }, img, h('div', null, h('b', null, FURNITURE[id]?.name), h('small', null, bonus ? 'Set complete! Bonus item unlocked.' : 'New item — it’s in your Decorate drawer.')));
    }),
    ...r.materials.map((id) => h('div', { class: 'reward-item' }, h('img', { class: 'swatch big', src: swatch(id), alt: '' }), h('div', null, h('b', null, MATERIALS[id]?.name), h('small', null, 'New material unlocked.')))),
    // Garment prizes (such as umbrellas) go to the wardrobe.
    ...GARMENTS.filter((g) => r.garments?.includes(g.id)).map((g) => {
      const img = h('img', { class: 'thumb' }) as HTMLImageElement;
      thumbInto(img, g.id);
      return h('div', { class: 'reward-item' }, img, h('div', null, h('b', null, g.name), h('small', null, 'Added to your wardrobe — wear it in Your look.')));
    }),
  );
  const prizes = items.length + r.materials.length + (r.garments?.length ?? 0);
  if (prizes) sfx.chime(); else sfx.coin();
  const m = modal(r.tokens > 0 || prizes ? 'Nicely done' : 'Thanks for playing', body, { onClose });
  body.append(h('div', { class: 'row end' },
    items.length || r.materials.length ? btn('Decorate now', () => { m.close(); if (state.room?.id !== state.profile?.apartmentId) app.goHome().then(() => state.setMode('edit')); else state.setMode('edit'); }, 'ghost') : null,
    btn('Lovely', () => m.close(), 'primary')));
}
