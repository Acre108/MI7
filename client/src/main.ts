// Boot: sign in, connect, then wire network events → state → renderer and UI.

// First, so a held-still preview's clock and dice are in place before anything uses them.
import './still';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
// The Lamplight & Plum palette's names and counts (docs/plan-palette.md).
import '@fontsource/fraunces/600.css';
import '@fontsource/ibm-plex-mono/500.css';
import './styles.css';
import type { ServerEvent } from '../../shared/protocol';
import { ambience } from './ambience';
import { sfx } from './audio';
import { app } from './app';
import { Controller } from './controller';
import { net } from './net';
import { World } from './render/world';
import { backdropFor, outlook } from '../../shared/backdrops';
import { setShapeTraits } from './render/style';
import { state } from './state';
import { openAvatarEditor } from './ui/avatarEditor';
import { btn, h, modal, toast } from './ui/dom';
import { buildHud } from './ui/hud';
import { installDebugMenu } from './ui/debugMenu';
import { showLogin } from './ui/login';
import { showReward } from './ui/panels';
import { GAME_LAUNCHERS } from './games/registry';

const root = document.getElementById('app')!;
const TOKEN_KEY = 'pc.token';
const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
const setToken = (t: string | null) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ } };

let started = false;
/** Set once the server has accepted the token, so a later rejection signs out even before the game starts (e.g. on the settlement picker). */
let signedIn = false;

function handle(ev: ServerEvent) {
  switch (ev.t) {
    case 'welcome':
      state.blocked = new Set(ev.blocked);
      app.serverOffset = ev.serverTime - Date.now();
      state.setProfile(ev.profile);
      break;
    case 'profile': state.setProfile(ev.profile); break;
    case 'room.layout':
      if (state.room?.id === ev.roomId) { state.room.layout = ev.layout; state.emit('layout', ev.layout); app.world?.pets.sync(ev.pets); }
      break;
    case 'boardGames':
      if (state.room?.id === ev.roomId) state.setBoardGames(ev.boards);
      break;
    case 'post':
      state.setPostUnread(ev.unread);
      if (ev.arrived) { sfx.pop(); toast(ev.from ? `A letter from ${ev.from} has arrived. Open your post from the envelope.` : 'A letter has arrived. Open your post from the envelope.', 'info'); }
      break;
    case 'werewolf.changed': state.emit('werewolf', ev); break;
    case 'werewolf.message': state.emit('werewolfMessage', ev); break;
    case 'pet.move': case 'pet.idle':
      if (ev.roomId === state.room?.id) app.world?.pets.update(ev.motion);
      break;
    case 'pet.greet':
      if (ev.roomId === state.room?.id) app.world?.pets.greet(ev.uid);
      break;
    case 'room.meta':
      if (state.room?.id === ev.room.id) { state.room = { ...ev.room }; state.emit('meta', state.room); }
      break;
    case 'room.links':
      if (state.room?.id === ev.roomId) {
        state.links = ev.links;
        app.world?.setDoorLabels(corridorLabels());
      }
      break;
    case 'court.people':
      if (state.room?.id === ev.roomId) state.setCourtPeople(ev.people);
      break;
    case 'presence.join':
      state.occupants.set(ev.occupant.userId, ev.occupant);
      state.emit('join', ev.occupant);
      break;
    case 'presence.leave':
      state.occupants.delete(ev.userId);
      state.emit('leave', ev.userId);
      break;
    case 'avatar.position':
      state.occupants.set(ev.occupant.userId, ev.occupant);
      app.world?.addAvatar(ev.occupant, app.serverOffset);
      break;
    case 'avatar.move': {
      const o = state.occupants.get(ev.userId);
      if (o) { o.x = ev.path.at(-1)?.[0] ?? ev.from[0]; o.z = ev.path.at(-1)?.[1] ?? ev.from[1]; o.state = ev.sit ? 'sit' : 'stand'; }
      state.emit('move', { userId: ev.userId, from: ev.from, path: ev.path, startedAgo: 0, sit: ev.sit });
      break;
    }
    case 'avatar.emote': {
      const o = state.occupants.get(ev.userId);
      if (o && ev.kind !== 'wave') o.state = ev.kind;
      state.emit('emote', { userId: ev.userId, kind: ev.kind });
      break;
    }
    case 'avatar.look': {
      const o = state.occupants.get(ev.userId);
      if (o) o.avatar = ev.avatar;
      state.emit('look', { userId: ev.userId, avatar: ev.avatar });
      break;
    }
    case 'avatar.traits': {
      const o = state.occupants.get(ev.userId);
      if (o) {
        o.traits = ev.traits;
        o.avatarShape = ev.avatarShape;
        app.world?.setAvatarShape(ev.userId, ev.avatarShape);
      }
      break;
    }
    case 'chat': state.addChat(ev.message); break;
    case 'guestbook.new': state.emit('guestbook', { kind: 'new', post: ev.post }); break;
    case 'guestbook.deleted': state.emit('guestbook', { kind: 'deleted', postId: ev.postId }); break;
    case 'friends.changed': state.emit('friends', null); break;
    case 'kicked':
      toast(`${ev.by} asked you to leave ${ev.roomName}. Heading home.`, 'warn');
      app.goHome();
      break;
    case 'room.closed':
      toast(ev.text);
      app.goHome();
      break;
    case 'work.changed': state.emit('work', ev.roomId); break;
    case 'notice': toast(ev.text, ev.tone ?? 'info'); break;
    case 'reward': showReward(ev.reward); break;
    case 'weather': state.setWeather(ev.weather); break;
    case 'snowman': if (ev.roomId === state.room?.id) state.setSnowman(ev.snowman); break;
    case 'weather.strike': {
      // Everyone outdoors sees the flash at the same moment; everyone hears the thunder.
      const lag = Date.now() + app.serverOffset - ev.at;
      app.world?.weather.strike(performance.now() - Math.max(0, lag));
      ambience.thunder(ev.distance);
      break;
    }
  }
}

function corridorLabels() {
  return Object.fromEntries(state.links.flatMap((l) => (l.kind === 'flat' && l.door ? [[`${l.door.wall}:${l.door.u}`, l.label]] : [])));
}

function startGame() {
  root.replaceChildren();
  const stage = h('div', { id: 'stage' });
  const hud = h('div', { id: 'hud' });
  root.append(stage, hud);
  setShapeTraits(state.profile?.traits);
  const world = new World(stage);
  state.on('profile', profile => {
    if (setShapeTraits(profile.traits)) world.refreshRenderStyle();
  });
  const ctrl = new Controller(world, world.renderer.domElement);
  app.world = world;
  app.ctrl = ctrl;

  state.on('room', (room) => {
    world.clearAvatars();
    // A balcony looks out from its home's address (shared/backdrops.ts).
    // Its windows show what each side of the home looks onto, from its address.
    // A corridor's flat doors carry their homes' names.
    // The Court's backdrop shows the neighbours' balconies round it, and a balcony over the
    // Court shows the Court below, with whoever's in it.
    const view = backdropFor(state.shape!, room);
    world.setRoom(state.shape!, room.layout, state.you, view && { ...view, neighbours: state.neighbours, court: state.court ?? undefined }, outlook(state.shape!, room.address), corridorLabels());
    for (const o of state.occupants.values()) world.addAvatar(o, app.serverOffset);
  });
  state.on('layout', (l) => world.setLayout(l));
  state.on('boardGames', boards => world.setBoardGames(boards));
  state.on('join', (o) => world.addAvatar(o, app.serverOffset));
  state.on('leave', (id) => world.removeAvatar(id));
  state.on('move', (m) => world.moveAvatar(m.userId, m.from, m.path, m.startedAgo, m.sit));
  state.on('emote', (e) => world.emote(e.userId, e.kind));
  state.on('look', (l) => world.setLook(l.userId, l.avatar));
  state.on('weather', (w) => world.weather.setWeather(w));
  state.on('snowman', (s) => world.setSnowman(s));
  state.on('windows', (w) => world.setSeenWindows(w));
  state.on('courtPeople', (people) => world.setCourtPeople(people));
  world.setSnowman(state.snowman);
  if (state.weather) world.weather.setWeather(state.weather);
  world.onFrame.push((dt) => ambience.update(world.weather.fx, world.weather.isOutdoor, world.sheltered(state.you), dt));

  buildHud(hud, logout);
  installDebugMenu(hud, true);
}

async function connect(token: string) {
  try {
    await net.connect(token);
  } catch {
    setToken(null);
    showLogin(root, onToken, 'Your session has ended. Sign in again to pick up where you left off.');
    return;
  }
  setToken(token);
  signedIn = true;
  // The welcome event arrives right after the socket opens.
  if (!state.profile) await new Promise<void>((resolve) => { const off = state.on('profile', () => { off(); resolve(); }); });
  // Everyone picks a settlement before their first look at the game.
  if (!started && !state.profile!.settlement) {
    const { showSettle } = await import('./ui/settle');
    await new Promise<void>((resolve) => showSettle(root, { current: null, onDone: () => resolve() }));
  }
  if (!started) { started = true; startGame(); }
  // Back to a board game left mid-match, if any.
  const seats = await Promise.all((['reversi', 'go', 'chess'] as const).map(async game =>
    ({ game, at: await net.request(`${game}.resume`, {}).catch(() => null) })));
  const resume = seats.find(seat => seat.at);
  await app.goToOrHome(resume?.at?.roomId ?? state.room?.id ?? state.profile!.apartmentId);
  if (resume?.at && state.room?.id === resume.at.roomId) GAME_LAUNCHERS[resume.game](resume.at.tableId);
  if (state.profile?.isNew) {
    let prompted = false;
    openAvatarEditor(true, () => {
      if (prompted) return;
      prompted = true;
      offerFirstDecoration();
    });
  }
}

function offerFirstDecoration() {
  const room = state.room;
  if (!state.isOwner || !room) return;
  const inDrawer = (state.profile?.inventory.succulent ?? 0) > 0;
  const plant = room.layout.items.find((item) => item.def === 'succulent');
  if (!inDrawer && !plant) return;
  const actions = h('div', { class: 'row end' });
  const prompt = modal('Find a spot for your succulent', h('div', { class: 'stack' },
    h('p', null, 'Pick a spot that turns green. Press Q or E, or use the side arrows, to see your room from another angle.'), actions));
  actions.append(btn('Maybe later', () => prompt.close(), 'ghost'), btn(inDrawer ? 'Place succulent' : 'Move succulent', () => {
    prompt.close();
    if (state.room?.id !== room.id) return;
    if (inDrawer) app.ctrl.startPlacing('succulent');
    else if (plant) {
      state.setMode('edit');
      app.ctrl.select({ uid: plant.uid, wall: false });
      app.ctrl.startMoving();
    }
  }, 'primary'));
}

function onToken(token: string) { connect(token); }

function logout() {
  const token = getToken();
  net.close();
  setToken(null);
  if (token) fetch('/api/logout', { method: 'POST', body: JSON.stringify({ token }) }).catch(() => {});
  location.reload();
}

net.on(handle);
net.onStatus = (s) => {
  if (s === 'reconnecting') toast('Connection lost — reconnecting…', 'warn');
  // The server rejected the saved sign-in mid-session (e.g. signed out elsewhere).
  if (s === 'unauthorised' && signedIn) { setToken(null); location.reload(); }
  if (s === 'open' && started && state.room) {
    if (state.editingLocation && app.ctrl.canUndo) toast('The connection dropped. Your unsaved location edits were lost.', 'warn');
    state.editingLocation = false;
    void app.goToOrHome(state.room.id);
  }
  if (s === 'replaced') {
    document.body.append(h('div', { class: 'modal-back' }, h('div', { class: 'modal' }, h('h2', null, 'Signed in elsewhere'),
      h('p', null, 'You opened Pebble Court in another tab or device.'), h('button', { class: 'btn primary', onclick: () => location.reload() }, 'Use it here'))));
  }
};

// Read-only handle for debugging and automated tests. The server validates
// everything, so exposing client state here grants nothing.
(window as any).pebble = { app, state, ambience };

const saved = getToken();
if (new URLSearchParams(location.search).has('showroom')) import('./showroom').then((m) => m.startShowroom(root));
else if (new URLSearchParams(location.search).has('reference')) import('./reference').then((m) => m.startReference(root));
// Preview of the region map with no server: counts stay empty and moving in is refused.
// /?settle=2 starts the map turned twice, for checking each side.
else if (new URLSearchParams(location.search).has('settle')) import('./ui/settle').then((m) => m.showSettle(root, {
  current: null, onDone: () => location.reload(), turns: Number(new URLSearchParams(location.search).get('settle')) || 0,
}));
else if (saved) connect(saved); else showLogin(root, onToken);
