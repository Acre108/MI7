// Wind Chimes: listen to a tune, play it back, and it grows by a note each round.
// The server writes the tune and judges each answer; this screen plays it and
// collects taps (click, touch, or keys 1–4).

import { CHIMES_GAME, minigameCard } from '../../../shared/minigames';
import type { Reward } from '../../../shared/types';
import { sfx } from '../audio';
import { net } from '../net';
import { btn, h, modal, toast } from '../ui/dom';
import { showReward } from '../ui/panels';

const R = CHIMES_GAME.rules;
const COLOURS = ['#ec9a86', '#f6d88a', '#a8c79e', '#86bccb', '#c8b5e6', '#f2bcc4'];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function openChimes() {
  let session: Awaited<ReturnType<typeof net.request<'chimes.start'>>>;
  try { session = await net.request('chimes.start', {}); }
  catch (e) { toast((e as Error).message, 'warn'); return; }

  let finished = false;
  let listening = true;
  let saving = false;
  let ending = false;
  let tune = session.tune;
  let taps: number[] = [];
  let answerTimer: ReturnType<typeof setInterval> | null = null;

  const status = h('p', { class: 'chimes-status' }, 'Listen…');
  const timeBar = h('div', { class: 'bar timer' }, h('span'));
  const stats = h('div', { class: 'row between' }, h('span', { class: 'tune-len' }), h('span', { class: 'best' }, 'Best: —'));
  const chimes = Array.from({ length: R.chimes }, (_, i) => h('button', {
    class: 'chime', style: { '--chime': COLOURS[i % COLOURS.length] } as any, 'aria-label': `Chime ${i + 1}`,
    onclick: () => tap(i),
  }, h('span', { class: 'chime-key' }, String(i + 1))) as HTMLButtonElement);
  const row = h('div', { class: 'chimes-row', style: { gridTemplateColumns: `repeat(${R.chimes}, 1fr)` } }, ...chimes);
  const early = btn('Finish early', () => void endEarly(), 'ghost small');
  const actions = h('div', { class: 'row end' }, early);
  const body = h('div', { class: 'chimes' }, h('p', { class: 'muted-text' }, minigameCard(CHIMES_GAME).howTo), status, timeBar, row, stats, actions);

  const onKey = (e: KeyboardEvent) => {
    const n = Number(e.key);
    if (Number.isInteger(n) && n >= 1 && n <= R.chimes) { e.preventDefault(); tap(n - 1); }
  };
  document.addEventListener('keydown', onKey);
  const m = modal(CHIMES_GAME.title, body, {
    onClose: () => {
      document.removeEventListener('keydown', onKey);
      stopTimer();
      if (!finished) {
        finished = true;
        net.request('chimes.end', { sessionId: session.sessionId }).then(r => showReward(r.reward))
          .catch(e => toast((e as Error).message, 'warn'));
      }
    },
  });

  const ring = async (i: number, ms = 260) => {
    sfx.chimeNote(i);
    chimes[i].classList.add('lit');
    await wait(ms);
    chimes[i].classList.remove('lit');
  };

  function stopTimer() { if (answerTimer) clearInterval(answerTimer); answerTimer = null; }

  async function listen(seconds: number) {
    listening = true;
    taps = [];
    row.classList.add('listening');
    (stats.querySelector('.tune-len') as HTMLElement).textContent = `Tune: ${tune.length} notes`;
    status.textContent = 'Listen…';
    (timeBar.firstChild as HTMLElement).style.width = '100%';
    await wait(500);
    for (const n of tune) {
      if (finished || ending) return;
      await ring(n, R.notePace * 1000 * 0.6);
      await wait(R.notePace * 1000 * 0.4);
    }
    if (finished || ending) return;
    listening = false;
    row.classList.remove('listening');
    status.textContent = `Your turn: 0 of ${tune.length}`;
    // The answer window, after the tune has played.
    const answer = seconds - tune.length * R.notePace;
    const start = performance.now();
    stopTimer();
    answerTimer = setInterval(() => {
      const left = Math.max(0, answer - (performance.now() - start) / 1000);
      (timeBar.firstChild as HTMLElement).style.width = `${(left / answer) * 100}%`;
      timeBar.classList.toggle('low', left < 2);
      if (left <= 0) {
        stopTimer();
        status.textContent = 'Out of time. Imagine Sisyphus happy.';
        // Let the server's own deadline pass, then hand in what we have.
        setTimeout(() => submit(), 1800);
      }
    }, 100);
  }

  function tap(i: number) {
    if (finished || ending || saving || listening || taps.length >= tune.length) return;
    taps.push(i);
    ring(i, 180);
    status.textContent = `Your turn: ${taps.length} of ${tune.length}`;
    // A wrong note ends the round straight away; the server makes the call.
    if (taps[taps.length - 1] !== tune[taps.length - 1] || taps.length === tune.length) submit();
  }

  async function submit() {
    if (finished || listening || saving) return;
    listening = true;
    saving = true;
    stopTimer();
    // Hand in a full-length answer: after a slip, the rest repeats the wrong note.
    const notes = taps.length ? [...taps] : [0];
    while (notes.length < tune.length) notes.push(notes[notes.length - 1] === tune[notes.length] ? (tune[notes.length] + 1) % R.chimes : notes[notes.length - 1]);
    let res;
    try { res = await net.request('chimes.play', { sessionId: session.sessionId, notes }); }
    catch (e) {
      retry(e, () => { listening = false; void submit(); });
      return;
    } finally { saving = false; }
    if (finished) return;
    actions.replaceChildren(early);
    (stats.querySelector('.best') as HTMLElement).textContent = `Best: ${res.best || '—'}`;
    if (res.correct && !res.done) {
      sfx.right();
      status.textContent = 'Lovely! One more note…';
      tune = res.tune!;
      await wait(700);
      listen(res.roundSeconds!);
      return;
    }
    if (!res.correct) {
      sfx.wrong();
      status.textContent = res.timedOut ? 'The wind dropped.' : 'Not quite. Here’s how it went:';
      if (res.expected && !res.timedOut) for (const n of res.expected) { await ring(n, 220); await wait(80); }
    } else status.textContent = 'Every chime in tune!';
    finish(res.reward);
  }

  async function endEarly() {
    if (finished || saving) return;
    ending = true;
    saving = true;
    listening = true;
    stopTimer();
    try { finish((await net.request('chimes.end', { sessionId: session.sessionId })).reward); }
    catch (e) { retry(e, () => void endEarly()); }
    finally { saving = false; }
  }

  function retry(error: unknown, action: () => void) {
    if (finished) return;
    const message = (error as Error).message;
    status.textContent = message;
    actions.replaceChildren(message === 'That game has finished'
      ? btn('Close', () => finish(), 'ghost small')
      : btn('Try again', action, 'primary small'));
  }

  function finish(reward?: Reward) {
    if (finished) return;
    finished = true;
    stopTimer();
    setTimeout(() => { m.close(); if (reward) showReward(reward); }, 900);
  }

  listen(session.roundSeconds);
}
