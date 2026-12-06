import { adjacentBoardTables } from '../../../shared/placement';
import { FURNITURE } from '../../../shared/catalogue';
import { minigameCard, type MinigameDef } from '../../../shared/minigames';
import { discForSeat, TABLE_RECONNECT_SECONDS, type BoardLocation, type Disc, type TableAction, type TableMatch, type TableResult } from '../../../shared/boardGame';
import { app } from '../app';
import { net } from '../net';
import { state } from '../state';
import { btn, h, modal, toast } from '../ui/dom';

let showing = false;
export const coordinate = (square: number, size: number) => `${String.fromCharCode(97 + square % size)}${Math.floor(square / size) + 1}`;
export const colourName = (disc: Disc) => disc === 'black' ? 'Black' : 'White';
const DRAW_REASONS: Record<NonNullable<TableResult['draw']>, string> = {
  stalemate: 'by stalemate', material: 'with too little left to mate', repetition: 'by repetition',
  fifty: 'by the fifty-move rule', agreement: 'by agreement',
};

function occupantTables(id: string, arrived: boolean) {
  const occupant = state.occupants.get(id);
  if (!state.room || !state.shape || occupant?.state !== 'sit') return [];
  if (arrived && !app.world?.avatarAt(id, [occupant.x, occupant.z])) return [];
  return adjacentBoardTables(state.shape, state.room.layout, [occupant.x, occupant.z]);
}

export const seatedBoardTables = () => occupantTables(state.you, true);
interface CellView {
  label: string;
  disc: Disc | null;
  /** A chess piece's glyph, drawn in its side's colour, instead of a disc. */
  piece?: { glyph: string; colour: Disc };
  classes?: string;
  action?: () => void;
}
interface TableDisplay<A> {
  seat: number;
  paused: boolean;
  myTurn: boolean;
  act(action: A): void;
  render(): void;
  controls: HTMLElement;
}
interface BoardTableOptions<M extends TableMatch<unknown>, A> {
  game: MinigameDef;
  size: number;
  event: 'reversi.changed' | 'go.changed' | 'chess.changed';
  gridClass?: string;
  axes?: boolean;
  /** A square's name, for labels and the default status. Defaults to "a1" at the top left. */
  name?(square: number): string;
  /** Show the board turned round, for the player sitting at the far side. */
  flipped?(match: M, seat: number): boolean;
  /** Axis labels, left to right and top to bottom, as the board is shown. */
  axisLabels?(flipped: boolean): { files: string[]; ranks: string[] };
  fetch(location: BoardLocation): Promise<M | null>;
  action(location: BoardLocation, action: TableAction | A): Promise<M | null>;
  position(match: M, ui: TableDisplay<A>): {
    status?: string;
    score(disc: Disc): HTMLElement;
    cell(square: number): CellView;
  };
}

export async function openBoardTable<M extends TableMatch<unknown>, A>(options: BoardTableOptions<M, A>, requestedTable?: string) {
  const { game, size } = options;
  const name = options.name ?? ((square: number) => coordinate(square, size));
  const labels = options.axisLabels ?? (() => ({
    files: Array.from({ length: size }, (_, i) => String.fromCharCode(65 + i)),
    ranks: Array.from({ length: size }, (_, i) => String(i + 1)),
  }));
  if (showing) return;
  const room = state.room;
  const tables = seatedBoardTables().filter(table => !requestedTable || table.uid === requestedTable);
  if (!room || !tables.length) {
    toast(`Sit next to a table to play ${game.title}.`, 'warn');
    return;
  }
  if (tables.length > 1) {
    const choose = modal('Choose a table', h('div', { class: 'stack' }, tables.map(table =>
      btn(FURNITURE[table.def].name, () => { choose.close(); void openBoardTable(options, table.uid); }))));
    return;
  }
  const location = { roomId: room.id, tableId: tables[0].uid };
  const atTable = (id: string) => occupantTables(id, false).some(table => table.uid === location.tableId);
  showing = true;

  const status = h('p', { class: 'reversi-status', role: 'status' }, 'Looking for a table…');
  const warning = h('p', { class: 'reversi-warning', role: 'alert', hidden: true });
  const scores = h('div', { class: 'reversi-scores' });
  const grid = h('div', {
    class: `reversi-grid ${options.gridClass ?? ''}`, role: 'group', 'aria-label': `${game.title} board. Use arrow keys to explore.`,
    style: { gridTemplateColumns: `repeat(${size}, 1fr)` },
  });
  const controls = h('div', { class: 'row reversi-actions' });
  const files = h('div', { class: 'board-files', 'aria-hidden': 'true' });
  const ranks = h('div', { class: 'board-ranks', 'aria-hidden': 'true' });
  const boardArea = options.axes ? h('div', { class: 'board-axes' }, files, ranks, grid) : grid;
  let flipped: boolean | null = null;
  /** The square shown at display position `d`. */
  const squareAt = (d: number) => flipped ? size ** 2 - 1 - d : d;
  function orient(next: boolean) {
    if (next === flipped) return;
    flipped = next;
    const { files: f, ranks: r } = labels(next);
    files.replaceChildren(...f.map(text => h('span', null, text)));
    ranks.replaceChildren(...r.map(text => h('span', null, text)));
  }
  orient(false);
  const body = h('div', { class: 'reversi' }, scores, status, boardArea, warning, controls,
    h('details', null, h('summary', null, 'How to play'),
      h('p', null, minigameCard(game).howTo),
      h('p', null, `No clock. A dropped connection pauses play for up to ${TABLE_RECONNECT_SECONDS / 60} minutes, and leaving your chair ends the match.`)));

  let match: M | null = null;
  let closed = false;
  let busy = false;
  let reading = 0;
  let selected = 0;
  const cellActions: (CellView['action'])[] = [];
  const squares = Array.from({ length: size ** 2 }, (_, index) => h('button', {
    type: 'button', class: 'reversi-square', tabIndex: index === 0 ? 0 : -1,
    onfocus: () => {
      squares[selected].tabIndex = -1;
      selected = index;
      squares[index].tabIndex = 0;
    },
    onkeydown: (e: KeyboardEvent) => {
      const x = index % size, y = Math.floor(index / size);
      const next = { ArrowLeft: x > 0 ? index - 1 : index, ArrowRight: x < size - 1 ? index + 1 : index,
        ArrowUp: y > 0 ? index - size : index, ArrowDown: y < size - 1 ? index + size : index }[e.key];
      if (next !== undefined) { e.preventDefault(); e.stopPropagation(); squares[next].focus(); }
    },
    onclick: () => { if (!busy) cellActions[squareAt(index)]?.(); },
  }, h('span', { 'aria-hidden': 'true' })));
  grid.append(...squares);
  boardArea.hidden = true;
  const dialog = modal(game.title, body, { onClose: () => {
    closed = true;
    showing = false;
    offNet();
    offRoom();
    offJoin();
    offLeave();
    offMove();
    offEmote();
  } });
  const offNet = net.on(event => {
    if (event.t === options.event && event.roomId === location.roomId) void refresh();
  });
  const offRoom = state.on('room', room => { if (room.id === location.roomId && atTable(state.you)) void refresh(); else dialog.close(); });
  const offJoin = state.on('join', () => { if (match?.phase === 'finished') render(); });
  const offLeave = state.on('leave', () => { if (match?.phase === 'finished') render(); });
  const offMove = state.on('move', event => { if (event.userId === state.you && !atTable(state.you)) dialog.close(); });
  const offEmote = state.on('emote', event => { if (event.userId === state.you && event.kind !== 'wave') dialog.close(); });

  function error(message: string) {
    warning.textContent = message;
    warning.hidden = !message;
  }

  async function refresh() {
    const request = ++reading;
    try {
      const next = await options.fetch(location);
      if (closed || request !== reading) return;
      match = next;
      error('');
      render();
    } catch (e) {
      if (!closed && request === reading) error((e as Error).message);
    }
  }

  async function act(action: TableAction | A) {
    if (busy || closed) return;
    busy = true;
    error('');
    try {
      const request = ++reading;
      const next = await options.action(location, action);
      if (!closed && request === reading) { match = next; render(); }
    } catch (e) {
      if (!closed) error((e as Error).message);
    } finally {
      busy = false;
    }
  }

  function render() {
    scores.replaceChildren();
    controls.replaceChildren();
    cellActions.length = 0;
    boardArea.hidden = !match || match.phase === 'waiting';
    if (!match) {
      status.textContent = 'The table is open.';
      controls.append(btn('Set out the board', () => void act({ kind: 'open' }), 'primary'));
      return;
    }
    const { id, revision, board, phase, turn, seats, lastMove, result } = match;
    const index = seats.findIndex(seat => seat.id === state.you);
    const seated = index >= 0;
    const send = (kind: 'join' | 'ready' | 'leave' | 'rematch') => void act({ kind, id, revision });
    if (phase === 'waiting') {
      status.textContent = seats.length === 1 ? `${seats[0].name} is looking for a second player.`
        : seats.map(seat => `${seat.name} · ${seat.ready ? 'Ready' : 'Choosing'}`).join(' / ');
      if (!seated && seats.length === 1) controls.append(btn('Join game', () => send('join'), 'primary'));
      if (seated) {
        if (seats.length === 2 && !seats[index].ready) controls.append(btn('Ready', () => send('ready'), 'primary'));
        controls.append(btn('Leave seat', () => send('leave'), 'ghost'));
      }
      return;
    }

    const away = seats.filter(seat => seat.awayUntil !== null);
    const myTurn = phase === 'playing' && !away.length && seated && turn === discForSeat(index);
    const position = options.position(match, { seat: index, paused: away.length > 0, myTurn, act, render, controls });
    scores.append(...seats.map((seat, i) => {
      const disc = discForSeat(i);
      return h('div', { class: 'reversi-score' }, h('span', { class: `reversi-disc ${disc}`, 'aria-hidden': 'true' }),
        h('span', null, `${seat.name}${seat.id === state.you ? ' (you)' : ''}`),
        position.score(disc));
    }));
    const turnName = seats[turn === 'black' ? 0 : 1].name;
    if (result) {
      const winner = result.winner ? seats[result.winner === 'black' ? 0 : 1].name : null;
      status.textContent = result.reason === 'abandoned' ? 'The match ended when a player left.'
        : winner ? `${winner} wins${result.reason === 'resignation' ? ' by resignation' : result.reason === 'checkmate' ? ' by checkmate' : ''}.`
        : result.draw ? `Draw ${DRAW_REASONS[result.draw]}.` : 'Draw.';
      if (seated && seats.every(seat => atTable(seat.id))) {
        controls.append(btn(seats[index].ready ? 'Rematch requested' : 'Rematch', () => send('rematch'), 'primary', { disabled: seats[index].ready }));
      }
      controls.append(btn('Open a new table', () => void act({ kind: 'open', id, revision }), 'ghost'));
    } else {
      status.textContent = away.length ? `Paused. Waiting for ${away.map(seat => seat.name).join(' and ')} to reconnect.`
        : position.status ?? `${lastMove === null ? '' : `Last move ${name(lastMove)}. `}${myTurn ? 'Your turn.' : `${turnName} to move.`}`;
      if (seated) {
        controls.append(btn('Resign…', () => {
          controls.replaceChildren(h('span', null, 'Resign this match?'), btn('Resign', () => send('leave'), 'warn'), btn('Cancel', render, 'ghost'));
        }, 'ghost'));
      }
    }
    orient(options.flipped?.(match, index) ?? false);
    board.forEach((_, d) => {
      const square = squareAt(d);
      const view = position.cell(square);
      cellActions[square] = view.action;
      const tile = squares[d];
      tile.className = `reversi-square ${view.classes ?? ''}`;
      tile.setAttribute('aria-disabled', String(!view.action));
      tile.setAttribute('aria-label', `${name(square)}, ${view.label}`);
      const mark = tile.firstElementChild as HTMLElement;
      mark.className = view.piece ? `chess-piece ${view.piece.colour}` : view.disc ? `reversi-disc ${view.disc}` : '';
      mark.textContent = view.piece?.glyph ?? '';
    });
  }
  await refresh();
}
