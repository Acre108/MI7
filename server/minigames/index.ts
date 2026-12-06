// Every minigame's server handlers, composed in one place for server/game.ts.
// A new game adds its module here and its listing to shared/minigames.ts.

import { chimesHandlers } from './chimes';
import { memoryHandlers } from './memory';

export const GAME_HANDLERS = { ...memoryHandlers, ...chimesHandlers };
export type GameOp = keyof typeof GAME_HANDLERS;
export const GAME_OPS = Object.keys(GAME_HANDLERS) as GameOp[];

export { releasePlayer, sweepSessions, type Player } from './sessions';
export { BoardGameError } from './boardTables';
export { reversiTables } from './reversi';
export { goTables, goView } from './go';
export { chessTables, chessView } from './chess';
export type { BoardTables } from './boardTables';
