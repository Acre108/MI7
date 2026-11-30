// The post: letters to one player, kept until they throw them away (docs/plan-werewolf.md,
// "The post"). Letters come through your home's front door and wait on the mat inside it,
// and the envelope on the HUD opens them from anywhere. Werewolf's slow games are the first
// to send them; anything else that needs to tell a player something while they're away can.

export interface Letter {
  id: string;
  /** Who it's from, as a reader sees it: "The narrator", or a player's name. */
  from: string;
  subject: string;
  /** Plain lines. `{at}` stands for `at`, shown in the reader's own time. */
  lines: string[];
  at?: number;
  /** What it's about, so the post can link to it (a Werewolf game's id). */
  about?: { kind: 'werewolf'; id: string };
  /** The player who wrote it, for letters between players: reply to them, report or block them. */
  sender?: { id: string; name: string };
  /** A postcard's picture (`POSTCARDS`); a plain letter has none. */
  card?: PostcardId;
  sentAt: number;
  readAt: number | null;
}

/** How many letters a player keeps before the oldest read ones are thrown away. */
export const POST_KEEP = 60;
/** How many unread letters show as a stack on the mat (more just make it no taller). */
export const MAT_STACK_MAX = 5;

// Letters between players. Anyone can write to any resident by name; these limits keep it
// friendly, and a block either way stops letters both ways.
export const POST_SUBJECT_MAX = 60;
export const POST_TEXT_MAX = 600;
/** Lines kept from a letter; more run together into the last. */
export const POST_LINES_MAX = 12;
/** Letters a player can send in a day, to anyone. */
export const POST_PER_DAY = 10;
/** Letters a player can send the same person in a day. */
export const POST_PER_PERSON_PER_DAY = 3;

/** A postcard holds less than a letter. */
export const POSTCARD_TEXT_MAX = 200;

/** Postcard pictures: a sky, the land or sea below, and something in it. Saved by id, so
 *  never rename one. The colours are the card's own artwork, drawn through the palette. */
export const POSTCARDS = {
  harbour: { name: 'Harbour at dusk', sky: '#f2b38a', ground: '#5f8fb0', accent: '#fbf7f1', motif: 'boats' },
  hills: { name: 'Rolling hills', sky: '#bfe0f2', ground: '#8fbf6f', accent: '#f6d88a', motif: 'sun' },
  'high-street': { name: 'The high street', sky: '#f6dcc2', ground: '#c98d6a', accent: '#ec9a86', motif: 'roofs' },
  moonlit: { name: 'Moonlit village', sky: '#3d3554', ground: '#2c2a3a', accent: '#f3d38a', motif: 'moon' },
  meadow: { name: 'Wildflower meadow', sky: '#d6ecf7', ground: '#a8c79e', accent: '#e59aa6', motif: 'flowers' },
  snow: { name: 'First snow', sky: '#c8dbf3', ground: '#fbf7f1', accent: '#a58fc0', motif: 'flakes' },
} as const;
export type PostcardId = keyof typeof POSTCARDS;
export const POSTCARD_IDS = Object.keys(POSTCARDS) as PostcardId[];

// Pinboards: a wall piece in your home where you pin letters and postcards for visitors to
// read. Each pin is a copy, so throwing the letter away doesn't take it off the board.
export const PINBOARD = 'pinboard';
export const PIN_LIMIT = 6;

export interface PinnedNote {
  /** The letter it was pinned from. */
  id: string;
  from: string;
  subject: string;
  /** As in the letter: `{at}` stands for `at`, shown in each reader's own time. */
  lines: string[];
  at?: number;
  card?: PostcardId;
  sentAt: number;
  /** Who wrote it, if a player did: visitors can report it. */
  senderId?: string;
}

/** What goes on the board when a letter is pinned: a copy of the letter. */
export function pinNote(letter: Letter): PinnedNote {
  return {
    id: letter.id, from: letter.from, subject: letter.subject, lines: letter.lines, sentAt: letter.sentAt,
    ...(letter.at !== undefined ? { at: letter.at } : {}),
    ...(letter.card ? { card: letter.card } : {}), ...(letter.sender ? { senderId: letter.sender.id } : {}),
  };
}

/** A letter's text as lines: blank lines dropped, at most `POST_LINES_MAX`. */
export function letterText(text: string, max = POST_TEXT_MAX): string[] {
  const lines = text.slice(0, max).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  return lines.length > POST_LINES_MAX ? [...lines.slice(0, POST_LINES_MAX - 1), lines.slice(POST_LINES_MAX - 1).join(' ')] : lines;
}

/** A letter's lines with its time filled in, for this reader. */
export function letterLines(letter: Pick<Letter, 'lines' | 'at'>, format: (at: number) => string): string[] {
  return letter.lines.map(line => letter.at === undefined ? line : line.replaceAll('{at}', format(letter.at)));
}
