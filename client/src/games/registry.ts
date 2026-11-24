// Which screen opens for each game in the shared listing (shared/minigames.ts).
// A new game adds its listing there, its server module in server/minigames/, and a line here.

import { openChimes } from './chimes';
import { openMemory } from './memory';

export const GAME_LAUNCHERS: Record<string, () => void> = {
  memory: openMemory,
  chimes: openChimes,
};
