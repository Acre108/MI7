// The in-game HUD: room card, pebble counter, dock, chat (log + speech bubbles),
// view controls, the decorate drawer and the item toolbar.

import { PET_LIMIT, PETS } from '../../../shared/pets';
import { FINISH_LIST, fitsFurniture } from '../../../shared/finishes';
import { finishPicker } from './finishPicker';
import { FURNITURE, FURNITURE_LIST, MATERIALS_LIST } from '../../../shared/catalogue';
import { CHAT_MAX, KICK_BAN_MINUTES } from '../../../shared/protocol';
import type { Access, ChatMessage, DoorTo } from '../../../shared/types';
import { app } from '../app';
import { isMuted, onAudioSettings, settings, sfx, updateSettings, type WeatherDetail } from '../audio';
import { areaAt, COURT_ID } from '../../../shared/rooms';
import { ROOFTOP_ID } from '../../../shared/rooftop';
import { VILLAGE_STREETS } from '../../../shared/village';
import { VILLAGE_INTERIOR_IDS } from '../../../shared/villageInteriors';
import { annexOf } from '../../../shared/balcony';
import { useLink, walkThrough } from './doorway';
import type { Link } from '../../../shared/links';
import { allowedHere } from '../../../shared/placement';
import { forecastLine, WEATHER_LABEL, type WeatherKind } from '../../../shared/weather';
import { SEASON_LABEL } from '../../../shared/seasons';
import { net } from '../net';
import { dusk, lowPoly, setPalette, setRenderMode } from '../render/style';
import { observeThumbnails, thumbInto } from '../render/thumbs';
import { state } from '../state';
import { openAvatarEditor } from './avatarEditor';
import { buildClock } from './clock';
import { btn, confirmBox, h, icon, modal, NO_AUTOFILL, toast } from './dom';
import { SNOWMAN, SNOWMAN_SLOTS, snowmanDone, type SnowmanSlot } from '../../../shared/snowman';
import { canWear, GARMENTS } from '../../../shared/clothing';
import { openCatalogue, openPlay, openShop, togglePanel } from './panels';
import { SHOP_BY_ROOM, SHOP_COUNTER } from '../../../shared/shops';
import { startPlayAlerts } from './playAlerts';
import { outcomeLabel, PERSONA_QUIZZES } from '../../../shared/personality';
import { ART_DISPLAY } from '../../../shared/creative';
import { openPixelPaint } from './pixelPaint';
import { openWorkStand } from './workStand';
import { seatedBoardTables } from '../games/boardTable';
import { openTableGames } from '../games/registry';
import { werewolfStage } from '../games/werewolfStage';
import { installDoormat, openPost } from './post';

const WEATHER_ICON = {
  clear: 'sun', cloudy: 'cloud', breezy: 'wind', drizzle: 'drizzle', rain: 'rain', storm: 'storm', fog: 'fog', snow: 'snow',
} as const satisfies Record<WeatherKind, string>;

let overlay: HTMLElement;
const bubbles = new Map<string, HTMLElement>(); // userId → stack element
const tags = new Map<string, HTMLElement>();

export function buildHud(root: HTMLElement, onLogout: () => void) {
  overlay = h('div', { class: 'overlay' });

  // ---------------------------------------------------------------- top left: room card
  const roomName = h('div', { class: 'room-name' });
  const roomOwner = h('div', { class: 'room-owner' });
  const access = h('span', { class: 'chip' });
  const weatherChip = h('span', { class: 'chip weather-chip' });
  const settingsBtn = btn(icon('gear', 18), () => openRoomSettings(), 'icon-btn ghost small', { 'aria-label': 'Room settings', title: 'Room settings' });
  // Where this room leads: a button for each way on (shared/links.ts), or the Court up to
  // the roof and back. A corridor's flat doors are left to their doors.
  const LINK_ICON: Partial<Record<DoorTo, Parameters<typeof icon>[0]>> = { balcony: 'tree', garden: 'tree', home: 'home', upstairs: 'star', downstairs: 'home', lift: 'map', corridor: 'home', out: 'map' };
  const linkTargets = (): { id: string; link?: Link; label: string; icon: Parameters<typeof icon>[0] }[] => {
    const r = state.room;
    if (!r) return [];
    const order: DoorTo[] = ['street', 'balcony', 'garden', 'home', 'upstairs', 'downstairs', 'lift', 'corridor', 'out'];
    const links = order.map((k) => state.links.find((l) => l.kind === k)).filter((l): l is Link => !!l);
    if (links.length) return links.slice(0, 3).map((link) => ({ id: link.to, link, label: link.label, icon: LINK_ICON[link.kind] ?? 'home' }));
    if (r.id === COURT_ID) return [{ id: ROOFTOP_ID, label: 'Up to the roof', icon: 'star' }];
    if (r.id === ROOFTOP_ID) return [{ id: COURT_ID, label: 'Down to the Court', icon: 'tree' }];
    return [];
  };
  const linkBtn = h('span', { class: 'row tight wrap room-links' });
  let nearbyBuilding: Link | undefined;
  const buildingBtn = h('button', { class: 'chip-btn small room-link', type: 'button', hidden: true, onclick: () => {
    if (nearbyBuilding) void useLink(nearbyBuilding);
  } });
  const shopBtn = h('button', { class: 'chip-btn small room-link', type: 'button', hidden: true, onclick: () => openShop() },
    icon('bag', 14), h('span', null, 'Shop'));
  const refreshBuilding = () => {
    const tile = app.world.avatarTile(state.you);
    let distance = 3;
    const trip = state.shopTrip;
    const destination = trip?.shop.street === state.room?.id
      ? state.links.find(link => link.to === trip?.shop.roomId && link.door?.facade) : undefined;
    nearbyBuilding = destination;
    app.world.setShopWaypoint(destination?.door ? [destination.door.x, destination.door.z] : undefined);
    if (!destination && tile) for (const link of state.links) {
      if (!link.door?.facade) continue;
      const steps = Math.abs(tile[0] - link.door.x) + Math.abs(tile[1] - link.door.z);
      if (steps >= distance) continue;
      distance = steps;
      nearbyBuilding = link;
    }
    buildingBtn.hidden = !nearbyBuilding;
    if (nearbyBuilding) {
      const label = `Enter ${nearbyBuilding.label}`;
      if (buildingBtn.textContent !== label) buildingBtn.textContent = label;
    }
  };
  state.on('shopTrip', trip => {
    refreshBuilding();
    if (trip && state.room?.id === trip.shop.street && !buildingBtn.hidden) buildingBtn.focus();
  });
  // The snowman button: build one once the snow has settled outdoors, help roll it, then dress it.
  const snowBtn = h('button', { class: 'chip-btn small room-link', onclick: async () => {
    sfx.click();
    const s = state.snowman;
    if (s && snowmanDone(s)) { openSnowmanWardrobe(); return; }
    try { await net.request('snowman.roll', {}); } catch (e) { toast((e as Error).message, 'warn'); }
  } });
  const refreshSnowman = () => {
    const s = state.snowman;
    const outdoor = !!state.shape?.outdoor;
    const snowy = (app.world?.weather.ground.snow ?? 0) >= SNOWMAN.snowToBuild;
    const label = !outdoor ? null : s ? (snowmanDone(s) ? 'Dress the snowman' : `Roll snow (${s.rolls}/${SNOWMAN.rolls})`) : snowy ? 'Build a snowman' : null;
    snowBtn.style.display = label ? '' : 'none';
    if (label && snowBtn.textContent !== label) snowBtn.replaceChildren(icon('star', 14), h('span', null, label));
  };
  // Seated at a game table: open its board, or get up. Hidden the rest of the time.
  const boardBtn = h('button', { class: 'chip-btn small room-link board-link', type: 'button', hidden: true, onclick: () => {
    sfx.click();
    openTableGames();
  } }, icon('star', 14), h('span', null, 'Board games'));
  const standFromTable = h('button', { class: 'chip-btn small room-link', type: 'button', hidden: true, onclick: () => {
    sfx.click();
    void net.request('emote', { kind: 'stand' }).catch(e => toast(e.message, 'warn'));
  } }, icon('seat', 14), h('span', null, 'Stand up'));
  const refreshBoardSeat = () => {
    boardBtn.hidden = standFromTable.hidden = !seatedBoardTables().length;
  };
  const roomCard = h('div', { class: 'card room-card' },
    h('div', { class: 'brand' }, h('span', { class: 'brand-dot' }), 'Pebble Court'),
    h('div', { class: 'row tight wrap room-title' }, roomName, settingsBtn, access, weatherChip),
    h('div', { class: 'row tight' }, roomOwner),
    h('div', { class: 'row tight wrap' }, linkBtn, buildingBtn, shopBtn, snowBtn, boardBtn, standFromTable, werewolfStage(overlay)));

  // The weather chip: an icon and a word, with a forecast on hover.
  const refreshWeather = () => {
    const w = state.weather;
    if (!w) { weatherChip.style.display = 'none'; return; }
    const now = Date.now() + app.serverOffset;
    const shownKind = now >= w.until ? w.next : w.kind;
    const outdoor = !!state.shape?.outdoor;
    weatherChip.style.display = '';
    weatherChip.replaceChildren(icon(WEATHER_ICON[shownKind], 14),
      h('span', null, outdoor ? WEATHER_LABEL[shownKind] : `${WEATHER_LABEL[shownKind]} outside`));
    // The real season (for the server's hemisphere), then the forecast: "Autumn · Rain soon".
    weatherChip.title = `${SEASON_LABEL[w.season]} · ${forecastLine(w, now)}`;
  };
  state.on('weather', refreshWeather);
  setInterval(refreshWeather, 30000);

  // In a location with several rooms, the card also says which one you're in.
  // What sort of shared place this is, for the line under its name.
  const sharedKind = (id: string, outdoor: boolean) => {
    const street = VILLAGE_STREETS.find((s) => s.id === id);
    if (street) return street.quay ? 'Waterfront' : 'High street';
    if (SHOP_BY_ROOM.has(id)) return 'Shop';
    if (VILLAGE_INTERIOR_IDS.has(id)) return id.endsWith(':upstairs') ? 'Upstairs' : 'On the high street';
    if (id === ROOFTOP_ID) return 'Shared rooftop';
    return outdoor ? 'Shared garden' : 'Shared house';
  };
  const ownerLine = () => {
    const r = state.room!, shape = state.shape;
    // A home's other rooms (balcony, garden or yard, upstairs) are named in the title,
    // so this line says whose home they belong to.
    if (annexOf(r.id) || r.ownerId) return r.ownerId === state.you ? 'Your home' : `${r.ownerName}’s home`;
    if (r.kind === 'corridor') return 'Shared corridor';
    const kind = sharedKind(r.id, !!shape?.outdoor);
    const tile = shape?.areas ? app.world.avatarTile(state.you) : null;
    const area = tile && shape ? areaAt(shape, tile[0], tile[1]) : null;
    return area ? `${kind} · ${area.name}` : kind;
  };
  setInterval(() => {
    if (state.room && state.shape?.areas) { const line = ownerLine(); if (roomOwner.textContent !== line) roomOwner.textContent = line; }
    refreshBoardSeat();
    refreshBuilding();
  }, 400);

  const refreshRoom = () => {
    const r = state.room;
    if (!r) return;
    roomName.textContent = r.name;
    roomName.title = r.name;
    shopBtn.hidden = !SHOP_BY_ROOM.has(r.id);
    roomOwner.textContent = ownerLine();
    access.textContent = { open: 'Open', friends: 'Friends only', locked: 'Locked' }[r.access];
    access.className = `chip access-${r.access}`;
    // A home's other rooms follow its access and settings, so they show neither.
    const annex = !!annexOf(r.id);
    access.style.display = r.ownerId && !annex ? '' : 'none';
    refreshWeather();
    settingsBtn.style.display = state.isOwner && !annex ? '' : 'none';
    // Through a door, you walk through it; elsewhere you just go.
    linkBtn.replaceChildren(...linkTargets().map((to) => h('button', { class: 'chip-btn small room-link', type: 'button', onclick: () => {
      sfx.click(); void (to.link ? useLink(to.link) : walkThrough(to.id));
    } }, icon(to.icon, 14), h('span', null, to.label))));
    refreshSnowman();
    refreshBoardSeat();
    refreshBuilding();
    editBtn.style.display = state.isOwner ? '' : 'none';
  };

  // ---------------------------------------------------------------- top right: pebbles + account
  // Start from the profile we already have; later changes arrive as profile events.
  const pebbles = h('span', { class: 'pebble-count' }, (state.profile?.tokens ?? 0).toLocaleString());
  // Kudos left to give this week, beside the pebbles. Fetched once, refreshed when the
  // allowance comes back on Monday, and kept current by the work stand after each gift.
  const kudosCount = h('span', { class: 'kudos-count' }, '–');
  const kudosCard = h('button', {
    class: 'card pebbles kudos', title: 'Kudos to give this week · resets on Monday',
    onclick: () => {
      sfx.click();
      if (state.room?.kind === 'apartment') openWorkStand();
      else toast('Give Kudos at a neighbour’s work stand, in their home');
    },
  }, icon('kudos', 20), kudosCount);
  let kudosReset: ReturnType<typeof setTimeout> | undefined;
  const fetchKudos = () => net.request('work.kudos', {}).then(k => state.setKudos(k)).catch(() => {});
  state.on('kudos', k => {
    const before = Number(kudosCount.textContent);
    if (Number.isFinite(before) && before !== k.remaining) {
      kudosCard.classList.remove('bump');
      void kudosCard.offsetWidth;
      kudosCard.classList.add('bump');
    }
    kudosCount.textContent = String(k.remaining);
    clearTimeout(kudosReset);
    kudosReset = setTimeout(fetchKudos, Math.max(1000, Math.min(k.resetAt - Date.now() + 1000, 2 ** 31 - 1)));
  });
  void fetchKudos();
  const soundBtn = btn(icon(isMuted() ? 'mute' : 'sound', 20), () => openSoundSettings(), 'icon-btn',
    { 'aria-label': 'Sound and weather settings', title: 'Sound and weather' });
  onAudioSettings(() => soundBtn.replaceChildren(icon(isMuted() ? 'mute' : 'sound', 20)));
  const postBadge = h('span', { class: 'badge' });
  state.on('post', n => { postBadge.textContent = n ? String(n) : ''; });
  installDoormat();
  const top = h('div', { class: 'top-right' },
    h('button', { class: 'card pebbles', title: 'Your pebbles — earn more in Play', onclick: () => { sfx.click(); openPlay(); } }, icon('pebble', 20), pebbles),
    kudosCard,
    btn(icon('shirt', 20), () => openAvatarEditor(), 'icon-btn', { 'aria-label': 'Change your look', title: 'Your look' }),
    btn([icon('users', 20), h('span', { class: 'badge', id: 'friend-badge' })], () => togglePanel('friends'), 'icon-btn', { 'aria-label': 'Friends', title: 'Friends' }),
    btn([icon('envelope', 20), postBadge], () => void openPost(), 'icon-btn', { 'aria-label': 'Your post', title: 'Your post' }),
    soundBtn,
    btn(icon('logout', 20), () => confirmBox('Sign out of Pebble Court?', 'Sign out', onLogout), 'icon-btn', { 'aria-label': 'Sign out', title: 'Sign out' }),
  );
  let lastTokens = -1;
  state.on('profile', (p) => {
    if (lastTokens >= 0 && p.tokens !== lastTokens) {
      pebbles.parentElement!.classList.remove('bump');
      void pebbles.offsetWidth;
      pebbles.parentElement!.classList.add('bump');
    }
    lastTokens = p.tokens;
    pebbles.textContent = p.tokens.toLocaleString();
    if (state.mode === 'edit') { renderDrawer(); renderToolbar(); }
  });

  // ---------------------------------------------------------------- dock
  const editBtn = btn([icon('brush'), h('span', null, 'Decorate')], () => state.setMode(state.mode === 'edit' ? 'walk' : 'edit'), 'dock-btn accent');
  const playBadge = h('span', { class: 'badge' });
  const dock = h('nav', { class: 'dock', 'aria-label': 'Main' },
    btn([icon('home'), h('span', null, 'Home')], () => { if (state.room?.id !== state.profile?.apartmentId) app.goHome(); else app.world.resetPan(); }, 'dock-btn'),
    btn([icon('tree'), h('span', null, 'Outside')], () => { if (state.room?.id !== COURT_ID) app.goTo(COURT_ID); else app.world.resetPan(); }, 'dock-btn', { title: 'Touch grass' }),
    // The map is how you get about: places to go, friends' homes, and moving house.
    btn([icon('map'), h('span', null, 'Map')], () => openMap(), 'dock-btn'),
    btn([icon('pin'), h('span', null, 'Guestbook')], () => togglePanel('guestbook'), 'dock-btn'),
    editBtn,
    btn([icon('bag'), h('span', null, 'Catalogue')], () => openCatalogue(), 'dock-btn'),
    btn([icon('star'), h('span', null, 'Play'), playBadge], () => openPlay(), 'dock-btn', { 'aria-label': 'Play' }),
  );
  startPlayAlerts(playBadge);

  // ---------------------------------------------------------------- chat
  const log = h('div', { class: 'chat-log', role: 'log', 'aria-label': 'Chat' });
  const logWrap = h('div', { class: 'card chat-panel' }, log);
  const input = h('input', { ...NO_AUTOFILL, name: 'chat-message', class: 'chat-input', maxLength: CHAT_MAX, placeholder: 'You can just say things…', 'aria-label': 'Chat message', enterKeyHint: 'send' }) as HTMLInputElement;
  const send = async () => {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    try { await net.request('chat', { text }); } catch (e) { toast((e as Error).message, 'warn'); input.value = text; }
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') send();
    if (e.key === 'Escape') input.blur();
    e.stopPropagation();
  });
  const emote = (kind: 'wave' | 'dance' | 'stand') => net.request('emote', { kind }).catch((e) => toast(e.message, 'warn'));
  const chatbar = h('div', { class: 'chatbar card' },
    btn(icon('chat', 20), () => logWrap.classList.toggle('open'), 'icon-btn ghost', { 'aria-label': 'Show chat log', title: 'Chat log' }),
    input,
    btn(icon('send', 20), send, 'icon-btn primary', { 'aria-label': 'Send' }),
    h('span', { class: 'divider' }),
    btn(icon('wave', 20), () => emote('wave'), 'icon-btn ghost', { 'aria-label': 'Wave', title: 'Wave' }),
    btn(icon('music', 20), () => emote('dance'), 'icon-btn ghost', { 'aria-label': 'Dance', title: 'Dance' }),
    btn(icon('seat', 20), () => sitNearest(), 'icon-btn ghost', { 'aria-label': 'Sit', title: 'Sit on the nearest seat' }),
  );

  const addLine = (m: ChatMessage) => {
    if (!m.system && state.hidden(m.userId)) return;
    const line = h('div', { class: `chat-line ${m.system ? 'system' : ''}` },
      m.system ? null : h('button', { class: 'chat-name', onclick: () => openPlayerCard(m.userId, m.name) }, m.name),
      h('span', { class: 'chat-text' }, m.text),
      m.system || m.userId === state.you ? null : h('button', {
        class: 'chat-report', title: 'Report this message', 'aria-label': 'Report this message',
        onclick: () => openReport(m.userId, m.name, m),
      }, icon('flag', 14)));
    const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 30;
    log.append(line);
    while (log.children.length > 150) log.firstChild!.remove();
    if (atBottom) log.scrollTop = log.scrollHeight;
  };
  state.on('chat', (m) => {
    addLine(m);
    if (!m.system && !state.hidden(m.userId)) { showBubble(m); if (m.userId !== state.you) sfx.blip(); }
  });

  // ---------------------------------------------------------------- view controls
  // The low-poly look (docs/plan-low-poly-style.md) is a preview: this switches it for this
  // browser only and rebuilds the current room in place. Other players keep their own look.
  const styleBtn = btn(icon('gem', 20), () => {
    setRenderMode(lowPoly() ? 'classic' : 'lowpoly');
    syncStyleBtn();
    app.world.refreshRenderStyle();
    toast(lowPoly() ? 'Low-poly look on (preview)' : 'Classic look', 'info');
  }, 'icon-btn ghost style-toggle');
  const syncStyleBtn = () => {
    const on = lowPoly();
    styleBtn.classList.toggle('on', on);
    styleBtn.setAttribute('aria-pressed', String(on));
    styleBtn.setAttribute('aria-label', 'Low-poly look (preview)');
    styleBtn.title = on ? 'Low-poly look: on. Click for the classic look' : 'Try the low-poly look (preview)';
  };
  syncStyleBtn();
  // The Lamplight & Plum palette (docs/plan-palette.md) is the default; pastel is kept per browser.
  const paletteBtn = btn(icon('palette', 20), () => {
    setPalette(dusk() ? 'pastel' : 'dusk');
    syncPaletteBtn();
    app.world.refreshRenderStyle();
    toast(dusk() ? 'Lamplight & Plum palette' : 'Pastel palette', 'info');
  }, 'icon-btn ghost style-toggle palette-toggle');
  const syncPaletteBtn = () => {
    const on = dusk();
    paletteBtn.classList.toggle('on', on);
    paletteBtn.setAttribute('aria-pressed', String(on));
    paletteBtn.setAttribute('aria-label', 'Lamplight & Plum palette');
    paletteBtn.title = on ? 'Lamplight & Plum palette: on. Click for pastel' : 'Back to the Lamplight & Plum palette';
  };
  syncPaletteBtn();
  const view = h('div', { class: 'view-controls card' },
    btn(icon('rotL', 20), () => app.world.rotateView(-1), 'icon-btn ghost', { 'aria-label': 'Rotate view left', title: 'Rotate (Q)' }),
    btn(icon('rotR', 20), () => app.world.rotateView(1), 'icon-btn ghost', { 'aria-label': 'Rotate view right', title: 'Rotate (E)' }),
    btn(icon('plus', 20), () => app.world.zoomBy(1.2), 'icon-btn ghost', { 'aria-label': 'Zoom in' }),
    btn(icon('minus', 20), () => app.world.zoomBy(1 / 1.2), 'icon-btn ghost', { 'aria-label': 'Zoom out' }),
    styleBtn,
    paletteBtn,
  );

  // ---------------------------------------------------------------- decorate drawer + toolbar
  const drawer = h('aside', { class: 'card drawer', 'aria-label': 'Decorate' });
  let drawerTab: 'items' | 'floor' | 'wall' | 'pets' = 'items';
  let locationFurnitureQuery = '';
  let savingLocation = false;
  const toolbar = h('div', { class: 'item-toolbar card' });
  const placingHint = h('div', { class: 'placing-hint card' });

  let stopDrawerThumbnails: (() => void) | undefined;
  function renderDrawer() {
    stopDrawerThumbnails?.();
    if (state.mode !== 'edit') { drawer.classList.remove('open'); return; }
    drawer.classList.add('open');
    const p = state.profile!;
    const location = state.editingLocation ? state.room : null;
    // Outdoors the ground and outside wall come with the place; pets live in the home.
    const shape = state.shape;
    const tabList = shape?.outdoor ? (['items'] as const) : location ? (['items', 'floor', 'wall'] as const) : (['items', 'floor', 'wall', 'pets'] as const);
    if (!(tabList as readonly string[]).includes(drawerTab)) drawerTab = 'items';
    const tabs = h('div', { class: 'tabs' },
      ...tabList.map((t) => h('button', {
        class: `tab ${drawerTab === t ? 'on' : ''}`, onclick: () => { sfx.click(); drawerTab = t; renderDrawer(); },
      }, { items: 'Furniture', floor: 'Floor', wall: 'Walls', pets: 'Pets' }[t])));
    let body: HTMLElement;
    if (drawerTab === 'pets') {
      const homes = state.room?.layout.pets ?? [];
      body = h('div', { class: 'stack' },
        ...Array.from(PETS.values()).filter(pet => p.inventory[pet.id]).map(pet =>
          btn(`Place ${pet.name} (${p.inventory[pet.id]} available)`, () => app.ctrl.startPlacing(pet.id), 'small')),
        ...homes.map(pet => btn(`Store ${PETS.get(pet.def)?.name} at home tile (${pet.x + 1}, ${pet.z + 1})`, async () => {
          try { await net.request('pet.pickup', { uid: pet.uid }); }
          catch (error) { toast((error as Error).message, 'warn'); }
        }, 'small ghost')),
        btn('Browse pets', () => openCatalogue('pets'), 'small'));
    } else if (drawerTab === 'items' && location) {
      const search = h('input', { ...NO_AUTOFILL, type: 'search', value: locationFurnitureQuery, placeholder: 'Find furniture', 'aria-label': 'Find furniture' });
      const grid = h('div', { class: 'grid inv-grid' });
      const draw = () => {
        stopDrawerThumbnails?.();
        const query = locationFurnitureQuery.toLowerCase().trim();
        const pieces = FURNITURE_LIST.filter(def => !def.window && !def.boughtBack &&
          def.id !== SHOP_COUNTER && (!shape || allowedHere(shape, def)) &&
          `${def.name} ${def.theme}`.toLowerCase().includes(query));
        grid.replaceChildren(...pieces.map(def => h('button', {
          class: `tile ${app.ctrl.placing?.def === def.id && !app.ctrl.placing.moving ? 'on' : ''}`,
          title: def.name, onclick: () => app.ctrl.startPlacing(def.id), type: 'button',
        }, h('img', { class: 'thumb', draggable: false, dataset: { furniture: def.id }, alt: '' }),
        h('span', { class: 'tile-name' }, def.name))));
        if (!pieces.length) grid.textContent = 'No matching furniture';
        const scroll = grid.closest<HTMLElement>('.drawer-body');
        if (scroll) stopDrawerThumbnails = observeThumbnails(scroll);
      };
      search.addEventListener('input', () => { locationFurnitureQuery = search.value; draw(); });
      draw();
      body = h('div', { class: 'stack' }, search, grid);
    } else if (drawerTab === 'items') {
      // A balcony only takes some shelves (garden and weather pieces).
      const owned = Object.entries(p.inventory).filter(([id, n]) => n > 0 && !PETS.has(id) && (!shape || !FURNITURE[id] || allowedHere(shape, FURNITURE[id])));
      const held = Object.entries(p.inventory).some(([id, n]) => n > 0 && !PETS.has(id));
      body = !owned.length && held && shape?.decorThemes
        ? h('div', { class: 'empty' }, h('p', null, `Only ${shape.decorThemes.join(' and ')} pieces fit out here.`), btn('Browse the Greenhouse', () => openCatalogue('garden'), 'primary'))
        : owned.length
        ? h('div', { class: 'grid inv-grid' }, ...owned.map(([id, n]) => {
          const img = h('img', { class: 'thumb', draggable: false }) as HTMLImageElement;
          thumbInto(img, id);
          const active = app.ctrl.placing?.def === id && !app.ctrl.placing.moving;
          return h('button', { class: `tile ${active ? 'on' : ''}`, title: FURNITURE[id]?.name, onclick: () => { app.ctrl.startPlacing(id); renderDrawer(); } },
            img, h('span', { class: 'tile-name' }, FURNITURE[id]?.name ?? id), h('span', { class: 'count' }, `×${n}`));
        }))
        : h('div', { class: 'empty' }, h('p', null, 'Everything you own is out on display.'), btn('Browse the catalogue', () => openCatalogue(), 'primary'));
    } else {
      const surface = drawerTab;
      const current = state.room?.layout[surface];
      body = h('div', { class: 'grid mat-grid' }, ...MATERIALS_LIST.filter((m) => m.surface === surface).map((m) => {
        const owns = !!location || p.materials.includes(m.id);
        return h('button', {
          class: `tile mat ${current === m.id ? 'on' : ''} ${owns ? '' : 'locked'}`, title: m.name,
          onclick: () => owns ? app.ctrl.applyMaterial(surface, m.id).then(renderDrawer) : openCatalogue('materials'),
        }, h('img', { class: 'swatch', dataset: { material: m.id }, alt: '' }), h('span', { class: 'tile-name' }, m.name),
        owns ? null : h('span', { class: 'count' }, m.price === null ? 'Earn' : `${m.price}`));
      }));
    }
    drawer.replaceChildren(
      h('div', { class: `drawer-head${location ? ' wrap' : ''}` }, h('h2', null, location ? 'Location draft' : 'Decorate'),
        btn([icon('undo', 18), 'Undo'], () => app.ctrl.undo(), 'small ghost', { disabled: !app.ctrl.canUndo, title: 'Undo (Ctrl+Z)' }),
        location ? btn('Discard', () => { if (!savingLocation) void app.goTo(location.id); }, 'small ghost', { disabled: savingLocation }) : null,
        location ? btn('Save to project', async () => {
          if (savingLocation) return;
          savingLocation = true;
          renderDrawer();
          try {
            const { path } = await net.request('debug.saveLocation', { roomId: location.id });
            if (state.room?.id === location.id) {
              state.editingLocation = false;
              state.setMode('walk');
            }
            toast(`Saved ${path}`, 'good');
          } catch (error) { toast((error as Error).message, 'warn'); }
          finally { savingLocation = false; renderDrawer(); }
        }, 'small primary', { disabled: savingLocation }) : btn([icon('check', 18), 'Done'], () => state.setMode('walk'), 'small primary')),
      tabs, ...(!shape?.outdoor && !location ? [btn('Pixel Paint', () => openPixelPaint(), 'small ghost')] : []), h('div', { class: 'drawer-body' }, body),
      h('div', { class: 'hint' }, location ? 'Furniture and materials come from the project catalogue. Save to publish the draft.' : drawerTab === 'pets' ? `Choose a pet, then click an open floor tile for its home. Up to ${PET_LIMIT} pets can live here.` : 'Click an item to place it. Click placed items to move, turn or store them. Small things can stand on tables.'),
    );
    if (drawerTab !== 'items' || location) stopDrawerThumbnails = observeThumbnails(drawer.querySelector<HTMLElement>('.drawer-body')!);
  }

  function renderToolbar() {
    const c = app.ctrl;
    if (state.mode === 'edit' && c.placing) {
      const def = FURNITURE[c.placing.def];
      placingHint.replaceChildren(...[
        h('span', null, h('b', null, def?.name ?? PETS.get(c.placing.def)?.name ?? ''), def?.kind === 'wall' ? ' — point at a wall' : ' — click a green spot'),
        def?.kind === 'floor' ? btn([icon('turn', 18), 'Turn'], () => c.rotate(), 'small', { title: 'Rotate (R)' }) : null,
        btn('Cancel', () => c.cancelPlacing(), 'small ghost', { title: 'Esc' })].filter((x): x is HTMLElement => !!x));
      placingHint.classList.add('show');
    } else placingHint.classList.remove('show');

    if (state.mode === 'edit' && c.selected && !c.placing) {
      const l = state.room!.layout;
      const it = c.selected.wall ? l.wallItems.find((w) => w.uid === c.selected!.uid) : l.items.find((i) => i.uid === c.selected!.uid);
      const def = it && FURNITURE[it.def];
      toolbar.replaceChildren(...[
        h('span', { class: 'toolbar-name' }, def?.name ?? ''),
        btn([icon('move', 18), 'Move'], () => c.startMoving(), 'small'),
        c.selected.wall ? null : btn([icon('turn', 18), 'Turn'], () => c.rotate(), 'small', { title: 'R' }),
        !state.editingLocation && it && Object.values<string>(ART_DISPLAY).includes(it.def) ? btn('Choose artwork', () => openPixelPaint(it.uid), 'small') : null,
        it && def ? finishPicker('Finish', FINISH_LIST.filter(f => state.profile!.finishes?.includes(f.id) && fitsFurniture(f, def)), it.finish, id => c.applyFinish(id)) : null,
        btn([icon('box', 18), state.editingLocation ? 'Remove' : 'Store'], () => c.pickupSelected(), 'small warn', { title: 'Delete' })].filter((x): x is HTMLElement => !!x));
      toolbar.classList.add('show');
    } else toolbar.classList.remove('show');
  }

  app.ctrl.onChange = () => { renderToolbar(); if (state.mode === 'edit') renderDrawer(); };

  state.on('mode', (m) => {
    document.body.classList.toggle('editing', m === 'edit');
    editBtn.classList.toggle('on', m === 'edit');
    renderDrawer();
    renderToolbar();
  });

  // ---------------------------------------------------------------- room changes
  state.on('room', () => {
    refreshRoom();
    for (const el of bubbles.values()) el.remove();
    bubbles.clear();
    for (const el of tags.values()) el.remove();
    tags.clear();
    for (const o of state.occupants.values()) addTag(o.userId, o.name);
    log.replaceChildren();
    addLine({ id: 'sys', userId: '', name: '', ts: Date.now(), system: true,
      text: state.isOwner ? 'Welcome home.'
        : !state.room!.ownerId ? `You ${state.shape?.outdoor ? 'stepped out into' : 'wandered into'} ${state.room!.name}.`
        : `You knocked and came into ${state.room!.name}.` });
  });
  state.on('meta', refreshRoom);
  state.on('snowman', refreshSnowman);
  setInterval(refreshSnowman, 2000);
  state.on('join', (o) => {
    addTag(o.userId, o.name);
    addLine({ id: 'j', userId: '', name: '', text: `${o.name} came in.`, ts: Date.now(), system: true });
    if (o.userId !== state.you) sfx.pop();
  });
  state.on('leave', (id) => {
    const name = tags.get(id)?.textContent;
    tags.get(id)?.remove(); tags.delete(id);
    bubbles.get(id)?.remove(); bubbles.delete(id);
    if (name) addLine({ id: 'l', userId: '', name: '', text: `${name} left.`, ts: Date.now(), system: true });
  });
  state.on('muted', () => { for (const [id, el] of tags) el.classList.toggle('muted', state.hidden(id)); });

  // ---------------------------------------------------------------- per-frame overlay positioning
  app.world.onFrame.push(() => {
    for (const [id, el] of tags) {
      const p = app.world.avatarScreen(id);
      if (!p) { el.style.display = 'none'; continue; }
      el.style.display = '';
      el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
      const stack = bubbles.get(id);
      if (stack) stack.style.transform = `translate(${p.x}px, ${p.y - 22}px) translate(-50%, -100%)`;
    }
    if (toolbar.classList.contains('show') && app.ctrl.selected) {
      const p = app.world.itemScreen(app.ctrl.selected.uid);
      if (p) toolbar.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -110%)`;
    }
  });

  // ---------------------------------------------------------------- keyboard
  window.addEventListener('keydown', (e) => {
    const typing = (e.target as HTMLElement)?.closest('input, textarea, select');
    if (typing || document.querySelector('.modal-back')) return;
    if (e.key === 'Enter') { input.focus(); e.preventDefault(); return; }
    if (e.key === 'q' || e.key === 'Q') app.world.rotateView(-1);
    if (e.key === 'e' || e.key === 'E') app.world.rotateView(1);
    if (e.key === '+' || e.key === '=') app.world.zoomBy(1.2);
    if (e.key === '-' || e.key === '_') app.world.zoomBy(1 / 1.2);
    if (state.mode !== 'edit') return;
    if (e.key === 'r' || e.key === 'R') app.ctrl.rotate();
    if (e.key === 'Escape') { if (!app.ctrl.cancelPlacing()) { if (app.ctrl.selected) app.ctrl.select(null); else state.setMode('walk'); } }
    if ((e.key === 'Delete' || e.key === 'Backspace') && app.ctrl.selected) app.ctrl.pickupSelected();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); app.ctrl.undo(); }
  });

  app.ctrl.onAvatarClick = (id) => {
    const o = state.occupants.get(id);
    if (o) openPlayerCard(id, o.name);
  };

  // The clock sits under the top-right buttons.
  root.append(overlay, h('div', { class: 'top-left' }, roomCard), h('div', { class: 'top-right-stack' }, top, buildClock()), view, drawer, toolbar, placingHint,
    h('div', { class: 'bottom' }, logWrap, chatbar, dock));
  refreshRoom();
}

// ---------------------------------------------------------------- bubbles + tags
function addTag(id: string, name: string) {
  if (tags.has(id)) return;
  const el = h('div', { class: `name-tag ${id === state.you ? 'me' : ''} ${state.hidden(id) ? 'muted' : ''}` }, name);
  overlay.append(el);
  tags.set(id, el);
}

function showBubble(m: ChatMessage) {
  let stack = bubbles.get(m.userId);
  if (!stack) {
    stack = h('div', { class: 'bubble-stack' });
    overlay.append(stack);
    bubbles.set(m.userId, stack);
  }
  const b = h('div', { class: 'bubble' }, h('b', null, m.name), ' ', m.text);
  stack.append(b);
  while (stack.children.length > 3) stack.firstChild!.remove();
  setTimeout(() => b.classList.add('fade'), 7000);
  setTimeout(() => b.remove(), 7600);
}

function sitNearest() {
  const me = app.world.avatarTile(state.you);
  const layout = state.room?.layout;
  if (!me || !layout) return;
  let best: [number, number] | null = null, bestD = Infinity;
  for (const it of layout.items) {
    const def = FURNITURE[it.def];
    if (!def?.seat || it.parent) continue;
    const [w, d] = it.rot % 2 ? [def.size[1], def.size[0]] : def.size;
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
      const dist = Math.hypot(it.x + i - me[0], it.z + j - me[1]);
      if (dist < bestD) { bestD = dist; best = [it.x + i, it.z + j]; }
    }
  }
  if (!best) return toast('No seats here yet', 'info');
  net.request('move', { x: best[0], z: best[1], sit: true }).catch((e) => toast(e.message, 'warn'));
}

// ---------------------------------------------------------------- player card / report / settings
export function openPlayerCard(userId: string, name: string) {
  const me = userId === state.you;
  const body = h('div', { class: 'stack player-card' });
  const m = modal(name, body);
  if (me) {
    const p = state.profile!;
    const toggle = h('label', { class: 'row tight toggle' },
      h('input', { type: 'checkbox', checked: p.traitsPublic, onchange: async (e: Event) => {
        try { await net.request('persona.visibility', { public: (e.target as HTMLInputElement).checked }); }
        catch (err) { toast((err as Error).message, 'warn'); }
      } }),
      h('span', null, 'Show quiz results on my player card'));
    body.append(h('p', null, "That’s you. Looking good."), traitList(p.traits ?? {}),
      Object.keys(p.traits ?? {}).length ? toggle : btn([icon('star', 18), 'Take a personality quiz'], () => { m.close(); openPlay('personality'); }, 'ghost'),
      btn([icon('shirt', 18), 'Change your look'], () => { m.close(); openAvatarEditor(); }, 'primary'));
    return;
  }
  body.append(traitList(state.occupants.get(userId)?.traits ?? {}));
  const muted = state.muted.has(userId);
  const blocked = state.blocked.has(userId);
  body.append(
    h('div', { class: 'row wrap' },
      btn([icon('heart', 18), 'Add friend'], async () => {
        try { const r = await net.request('friends.request', { username: name }); toast(r.message, 'good'); } catch (e) { toast((e as Error).message, 'warn'); }
      }, 'primary'),
      btn([icon(muted ? 'sound' : 'mute', 18), muted ? 'Unmute' : 'Mute'], () => {
        state.toggleMute(userId);
        toast(state.muted.has(userId) ? `${name} is muted — you won’t see their chat` : `${name} is unmuted`);
        m.close();
      }),
    ),
    h('div', { class: 'row wrap' },
      btn([icon('flag', 18), 'Report'], () => { m.close(); openReport(userId, name); }, 'ghost'),
      blocked
        ? btn('Unblock', async () => { const r = await net.request('safety.unblock', { userId }); state.blocked = new Set(r.blocked); state.emit('muted', state.muted); m.close(); toast(`${name} is unblocked`); }, 'ghost')
        : btn('Block', () => confirmBox(`Block ${name}? You won’t see each other’s chat or notes, and they can’t visit your home.`, 'Block', async () => {
          const r = await net.request('safety.block', { userId });
          state.blocked = new Set(r.blocked);
          state.emit('muted', state.muted);
          m.close();
          toast(`${name} is blocked`);
        }), 'ghost warn-text'),
      state.isOwner ? btn([icon('door', 18), 'Ask to leave'], () => confirmBox(`Ask ${name} to leave your home? They won’t be able to come back for ${KICK_BAN_MINUTES} minutes.`, 'Ask to leave', async () => {
        try { await net.request('safety.kick', { userId }); m.close(); } catch (e) { toast((e as Error).message, 'warn'); }
      }), 'ghost warn-text') : null,
    ),
  );
}

/** A player's personality results as small chips, in catalogue order. */
function traitList(traits: Record<string, string>): Node {
  const shown = PERSONA_QUIZZES.filter((q) => traits[q.id]);
  if (!shown.length) return document.createTextNode('');
  return h('div', { class: 'trait-list' }, ...shown.map((q) => h('div', { class: 'trait-chip', style: { '--theme': q.colour } as any, title: q.outcomes[traits[q.id]]?.blurb ?? '' },
    h('small', null, q.title), h('b', null, outcomeLabel(q.id, traits[q.id])))));
}

export function openReport(userId: string, name: string, message?: ChatMessage) {
  const reasons = ['Rude or hurtful', 'Spam', 'Inappropriate name or content', 'Something else'];
  let reason = reasons[0];
  const details = h('textarea', { maxLength: 300, rows: 3, placeholder: 'Anything else we should know? (optional)' }) as HTMLTextAreaElement;
  const body = h('div', { class: 'stack' },
    message ? h('blockquote', { class: 'quote' }, `“${message.text}”`) : null,
    h('div', { class: 'row wrap' }, ...reasons.map((r) => {
      const b = h('button', { class: `chip-btn ${r === reason ? 'on' : ''}`, onclick: () => { reason = r; body.querySelectorAll('.chip-btn').forEach((c) => c.classList.toggle('on', c.textContent === r)); } }, r);
      return b;
    })),
    details,
  );
  const m = modal(`Report ${name}`, body);
  body.append(h('div', { class: 'row end' }, btn('Cancel', () => m.close(), 'ghost'), btn('Send report', async () => {
    try {
      await net.request('safety.report', { userId, reason, messageId: message?.id, text: [message?.text, details.value].filter(Boolean).join(' | ') });
      m.close();
      toast('Thanks — your report has been sent. You can also mute or block them.', 'good');
    } catch (e) { toast((e as Error).message, 'warn'); }
  }, 'primary')));
}

/** Sound effects and weather ambience, each on/off with a volume, plus how much weather to draw. */
function openSoundSettings() {
  const row = (label: string, sub: string, on: boolean, vol: number, set: (on: boolean, vol: number) => void) => {
    const box = h('input', { type: 'checkbox', checked: on }) as HTMLInputElement;
    const slider = h('input', { type: 'range', min: 0, max: 100, value: Math.round(vol * 100), 'aria-label': `${label} volume`, class: 'grow' }) as HTMLInputElement;
    const apply = () => { set(box.checked, Number(slider.value) / 100); slider.disabled = !box.checked; };
    box.addEventListener('change', () => { apply(); sfx.click(); });
    slider.addEventListener('input', apply);
    slider.addEventListener('change', () => sfx.blip());
    slider.disabled = !on;
    return h('div', { class: 'field' },
      h('label', { class: 'row tight toggle' }, box, h('span', null, h('b', null, label), ' ', h('small', { class: 'muted-text' }, sub))),
      slider);
  };
  const details: [WeatherDetail, string][] = [['full', 'Full'], ['light', 'Light'], ['off', 'Off']];
  const detailRow = h('div', { class: 'row wrap' }, ...details.map(([d, label]) => h('button', {
    class: `chip-btn ${settings.detail === d ? 'on' : ''}`, dataset: { d },
    onclick: () => { updateSettings({ detail: d }); sfx.click(); detailRow.querySelectorAll('.chip-btn').forEach((c) => c.classList.toggle('on', (c as HTMLElement).dataset.d === d)); },
  }, label)));
  const body = h('div', { class: 'stack' },
    row('Sound effects', 'clicks, pops and chimes', settings.sfx, settings.sfxVolume, (sfxOn, v) => updateSettings({ sfx: sfxOn, sfxVolume: v })),
    row('Weather ambience', 'rain, wind, birds and thunder', settings.ambience, settings.ambienceVolume, (on, v) => updateSettings({ ambience: on, ambienceVolume: v })),
    h('div', { class: 'field' }, h('span', null, 'Weather detail'), detailRow,
      h('small', { class: 'muted-text' }, 'Light draws less rain and snow. Off keeps the sky but skips particles, puddles and cloud shadows.')),
  );
  modal('Sound and weather', body);
}

function openRoomSettings() {
  const r = state.room;
  if (!r || !state.isOwner) return;
  const name = h('input', { ...NO_AUTOFILL, name: 'room-name', value: r.name, maxLength: 32, 'aria-label': 'Room name' }) as HTMLInputElement;
  let access: Access = r.access;
  const opts: [Access, string, string][] = [
    ['open', 'Open', 'Anyone can drop by'],
    ['friends', 'Friends only', 'Only your friends can come in'],
    ['locked', 'Locked', 'Nobody but you'],
  ];
  const choices = h('div', { class: 'stack tight' }, ...opts.map(([a, label, sub]) => h('button', {
    class: `choice ${a === access ? 'on' : ''}`, dataset: { a },
    onclick: () => { access = a; choices.querySelectorAll('.choice').forEach((c) => c.classList.toggle('on', (c as HTMLElement).dataset.a === a)); },
  }, icon(a === 'locked' ? 'lock' : a === 'friends' ? 'users' : 'door', 20), h('span', null, h('b', null, label), h('small', null, sub)))));
  const body = h('div', { class: 'stack' }, h('label', { class: 'field' }, h('span', null, 'Name'), name), h('div', { class: 'field' }, h('span', null, 'Who can visit'), choices));
  const m = modal('Room settings', body);
  body.append(h('div', { class: 'row end' }, btn('Cancel', () => m.close(), 'ghost'), btn('Save', async () => {
    try { await net.request('room.settings', { name: name.value, access }); m.close(); toast('Saved', 'good'); } catch (e) { toast((e as Error).message, 'warn'); }
  }, 'primary')));
}


/** Dress the snowman with clothes you've unlocked: one row per slot, "None" to take a piece
 *  off. Everyone in the room sees the change. Free tops and bottoms go on in your colours. */
function openSnowmanWardrobe() {
  const body = h('div', { class: 'stack' });
  // However it closes (button, Escape, backdrop), stop listening for snowman changes.
  let off = () => {};
  const m = modal('Dress the snowman', body, { onClose: () => off() });
  const draw = () => {
    const s = state.snowman;
    if (!s || !snowmanDone(s)) { m.close(); return; }
    const wardrobe = state.profile?.wardrobe ?? [];
    const put = async (slot: SnowmanSlot, garment: string | null) => {
      sfx.click();
      try { await net.request('snowman.dress', { slot, garment }); } catch (e) { toast((e as Error).message, 'warn'); }
    };
    const LABEL: Record<SnowmanSlot, string> = { top: 'Top', bottom: 'Bottoms', hat: 'Hat', neck: 'Neckwear', umbrella: 'Umbrella' };
    body.replaceChildren(
      h('p', { class: 'muted-text' }, `Built by ${s.builders.join(', ')}. Lend it anything you’ve unlocked.`),
      ...SNOWMAN_SLOTS.map((slot) => {
        const mine = GARMENTS.filter((g) => g.slot === slot && canWear(g, wardrobe));
        return h('div', { class: 'field' }, h('span', null, LABEL[slot]),
          h('div', { class: 'row wrap tight' },
            h('button', { class: `chip-btn ${s.outfit[slot] ? '' : 'on'}`, onclick: () => put(slot, null) }, 'None'),
            ...mine.map((g) => h('button', { class: `chip-btn ${s.outfit[slot] === g.id ? 'on' : ''}`, onclick: () => put(slot, g.id) }, g.name))));
      }));
  };
  draw();
  off = state.on('snowman', draw);
}

/** The map of the Commons over the game: visit places and homes, or move house. */
export async function openMap() {
  sfx.click();
  const { showSettle } = await import('./settle');
  showSettle(document.getElementById('app') ?? document.body, {
    current: state.profile?.settlement ?? null,
    overlay: true,
    // After moving house, head straight to the new home.
    onDone: () => { app.goHome(); },
  });
}
