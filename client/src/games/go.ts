import { otherDisc, type Disc } from '../../../shared/boardGame';
import { GO_KOMI, GO_SIZE, goGroup, placeGoStone, scoreGo, type GoTurnAction, type GoView } from '../../../shared/go';
import { GO_GAME } from '../../../shared/minigames';
import { net } from '../net';
import { btn, h } from '../ui/dom';
import { colourName, coordinate, openBoardTable } from './boardTable';

export function openGo(tableId?: string) {
  let selected: number | null = null;
  let revisionKey = '';
  return openBoardTable<GoView, GoTurnAction>({
    game: GO_GAME, size: GO_SIZE, event: 'go.changed', gridClass: 'go-grid', axes: true,
    fetch: location => net.request('go.table', location),
    action: (location, action) => net.request('go.action', { ...location, action }),
    position(match, ui) {
      const { id, revision, board, turn, scoring, lastMove, captured, phase, seats, passes } = match;
      const key = `${id}:${revision}`;
      if (revisionKey !== key) {
        selected = null;
        revisionKey = key;
      }
      const reviewing = scoring && (phase === 'playing' || match.result?.reason === 'score') ? scoring : null;
      const area = reviewing ? scoreGo(board, reviewing.dead) : null;
      const stones = { black: 0, white: 0 };
      for (const stone of board) if (stone) stones[stone]++;
      const preview = selected !== null && !board[selected] && ui.myTurn && !reviewing
        ? placeGoStone(board, selected, turn, []) : null;
      const inspected = selected !== null && board[selected] && !reviewing ? goGroup(board, selected) : null;
      const player = seats[turn === 'black' ? 0 : 1].name;
      let status = `${passes === 1 ? `${colourName(otherDisc(turn))} passed. ` : ''}${lastMove === null ? '' : `Last move ${coordinate(lastMove, GO_SIZE)}. `}${captured.length ? `${captured.length} captured. ` : ''}${ui.myTurn ? 'Your turn.' : `${player} to move.`}`;

      if (reviewing && area) {
        const accepted = seats.filter((_, index) => reviewing.accepted[index]).map(seat => seat.name);
        const instructions = ui.seat >= 0 ? ' Select dead groups to mark or restore them.' : '';
        status = `Scoring.${instructions} ${accepted.length ? `Accepted by ${accepted.join(' and ')}.` : 'Both players must accept.'}`;
        ui.controls.append(h('span', { class: 'go-neutral' }, `${area.neutral} neutral points`));
        if (phase === 'playing' && ui.seat >= 0 && !ui.paused) {
          ui.controls.append(
            btn(reviewing.accepted[ui.seat] ? 'Score accepted' : 'Accept score', () => {
              ui.act({ kind: 'accept', id, revision, proposal: reviewing.proposal });
            }, 'primary', { disabled: reviewing.accepted[ui.seat] }),
            btn('Resume play', () => ui.act({ kind: 'resume', id, revision }), 'ghost'),
          );
        }
      } else if (phase === 'playing') {
        if (inspected && selected !== null) {
          const count = inspected.liberties.length;
          status += ` ${colourName(board[selected]!)} group at ${coordinate(selected, GO_SIZE)} has ${count} ${count === 1 ? 'liberty' : 'liberties'}.`;
        }
        if (preview && selected !== null) {
          status += preview.error ? ` ${preview.error}.` : ` Place at ${coordinate(selected, GO_SIZE)}?`;
        }
        if (ui.myTurn) {
          if (preview && !preview.error && selected !== null) {
            const square = selected;
            ui.controls.append(btn('Place stone', () => ui.act({ kind: 'move', id, revision, square }), 'primary'));
          }
          ui.controls.append(btn('Pass', () => ui.act({ kind: 'pass', id, revision }), 'ghost'));
        }
      }

      return {
        status,
        score(disc: Disc) {
          if (!area) return h('strong', { 'aria-label': `${stones[disc]} ${disc} stones` }, stones[disc]);
          const komi = disc === 'white' ? ` + ${GO_KOMI} komi` : '';
          return h('div', { class: 'go-score-value' }, h('strong', null, area.totals[disc]),
            h('small', null, `${area.stones[disc]} stones + ${area.territory[disc]} territory${komi}`));
        },
        cell(square) {
          const stone = board[square];
          const dead = reviewing?.dead.includes(square) ?? false;
          const territory = area?.owner[square];
          const isPreview = square === selected && Boolean(preview && !preview.error);
          const classes = [
            square < GO_SIZE ? 'go-top' : '', square >= GO_SIZE * (GO_SIZE - 1) ? 'go-bottom' : '',
            square % GO_SIZE === 0 ? 'go-left' : '', square % GO_SIZE === GO_SIZE - 1 ? 'go-right' : '',
            square === lastMove && !reviewing ? 'go-last' : '', dead ? 'go-dead' : '',
            isPreview ? 'go-preview' : '', captured.includes(square) && !reviewing ? 'go-captured' : '',
            inspected?.points.includes(square) ? 'go-inspected' : '',
            inspected?.liberties.includes(square) ? 'go-liberty' : '',
            territory ? `go-territory-${territory}` : area && (!stone || dead) ? 'go-neutral-point' : '',
            !stone && !area && [20, 24, 40, 56, 60].includes(square) ? 'go-star' : '',
          ].filter(Boolean);
          const label = stone ? `${stone} stone${dead ? ', marked dead' : ''}`
            : territory ? `${territory} territory` : area ? 'neutral point' : 'empty intersection';
          const mark = phase === 'playing' && reviewing && ui.seat >= 0 && !ui.paused && stone;
          const inspect = !reviewing && (stone || ui.myTurn);
          const action = mark ? () => ui.act({ kind: 'mark', id, revision, square })
            : inspect ? () => { selected = selected === square ? null : square; ui.render(); } : undefined;
          return { disc: stone ?? (isPreview ? turn : null), label, classes: classes.join(' '), action };
        },
      };
    },
  }, tableId);
}
