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
  sentAt: number;
  readAt: number | null;
}

/** How many letters a player keeps before the oldest read ones are thrown away. */
export const POST_KEEP = 60;
/** How many unread letters show as a stack on the mat (more just make it no taller). */
export const MAT_STACK_MAX = 5;

/** A letter's lines with its time filled in, for this reader. */
export function letterLines(letter: Letter, format: (at: number) => string): string[] {
  return letter.lines.map(line => letter.at === undefined ? line : line.replaceAll('{at}', format(letter.at)));
}
