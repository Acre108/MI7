# Werewolf in a location

A party game for 5 to 16 players, hosted in a place they can all walk into. Every night the wolves carry off a villager. Every day the village argues, votes, and sends someone packing. The village wins when the last wolf is gone, and the wolves win when they're as many as everyone else.

It runs at two speeds, chosen by the host:

- **An evening game** plays out in minutes, with everyone in the room together, like the board games.
- **A slow game** gives each day a real 24 hours, so people can play around work and time zones, and check in once or twice a day. There's no night to wait through: night orders are given during the day, and at dusk the results run all at once and arrive by post.

Both speeds share one rules engine. Only the clock, the presence rules, whether night is played or just resolved, and the way people hear the news change.

## Where it's played

A game belongs to a room. The host starts it from the Play panel while standing in a room they own (home, garden, upstairs) or a shared place where hosting is allowed: a Common Room, the Court, or the Roof Terrace. The room's `capacity` caps the seats, so a 12-capacity flat can't host 16.

- **Evening game:** players must be in the room to join, to start, and to stay in. Leaving, or a disconnect longer than the reconnect grace (`WEREWOLF_RECONNECT_SECONDS`, the same two minutes the board tables use), means you've wandered off: you stop voting, and your night action is skipped. You aren't replaced, and your role stays secret.
- **Slow game:** the room is the game's home, not a waiting room. You join a slow game in its room, and after that you can play it from anywhere: from the game's panel, your post, or Play. A chip on the room card shows the game to anyone who walks in. (Later: a noticeboard in the room, and the host's room on the "where to?" panel while the game runs.)

A host can run one game at a time, and a player can sit in one game per speed, so someone can be in a slow game and still join an evening one.

## The flow

An evening game plays the night out:

```
lobby ─→ first night ─→ day ─→ (last words) ─→ night ─→ day ─→ … ─→ result
```

A slow game folds the night into the day and resolves it at dusk:

```
lobby ─→ day 1 (talk, vote, give orders) ─→ dusk: results run, post goes out ─→ day 2 ─→ … ─→ result
```

The steps below describe the evening game; "Slow games: orders and dusk" says what changes.

1. **Lobby.** The host picks the speed and options, then players join. The game can start once `WEREWOLF_MIN_PLAYERS` (5) have joined. An evening lobby needs all of them in the room; a slow lobby stays open for sign-ups until the host starts it or the seats fill.
2. **First night.** Roles are dealt. Wolves learn who the other wolves are, and the seer looks at one player. Nobody is carried off, so no one leaves on the first morning without having played.
3. **Day.** At dawn the narrator says what happened in the night. Living players talk and vote. Votes can change until the deadline. A player can also vote for nobody.
   - When one name has a strict majority of living players, the day ends early.
   - At the deadline, the name with the most votes leaves. A tie, or nobody ahead of "nobody", means nobody leaves.
   - A player who leaves by vote gets last words (`LAST_WORDS_SECONDS`, evening games only) before night falls.
4. **Night.** Each role with a night action picks a target. The night ends when everyone who acts has acted, or at its deadline. Missing actions just don't happen.
   - Wolves choose together in their own chat. The most-chosen target is carried off; a tie between wolves means nobody is.
   - The doctor protects one player, never the same one two nights running. A protected target survives, and the morning says "nobody was taken".
   - The seer learns whether one player is a wolf.
5. **Result.** Checked after every departure. The end screen shows every role and replays the nights, so everyone can see who did what.

Roles are revealed when a player leaves, by vote or in the night. Hosts can turn this off for a harder game (`revealRoles`).

### Slow games: orders and dusk

A slow game has no night phase. Each day is the whole cycle:

- **During the day,** everyone talks and votes, and each role with a night action gives an **order** from the game panel: the wolves' target, the doctor's patient, the seer's question. Orders are sealed: nobody else sees them, and they can be changed until dusk. Wolves see each other's choices and agree in their own channel. A role with no order given at dusk does nothing that night.
- **At dusk,** at the host's fixed time, the server runs the results in one go, in this order:
  1. **The vote.** The most-voted player leaves (a tie, or "nobody" in the lead, sends nobody). Any orders they gave are dropped, and any orders aimed at them fizzle.
  2. **The win check.**
  3. **The night,** from the orders of everyone still in: the doctor's protection, then the wolves' target (the most-chosen among the wolves; a tie means nobody), then the seer's answer.
  4. **The win check** again.
  5. **The post.** Every player gets a letter (see "The post"), and the next day begins at once.
- **No first night.** Roles are dealt when the game starts, and the wolves' letters name each other. Day 1 is a normal day with orders, so the seer's first answer and the first night's loss both come at the first dusk.
- **A majority doesn't end a slow day early.** Everyone gets until dusk to have their say and give orders, so the post always goes out at the same time.

The vote runs first, as the night begins, so wolves and the doctor are guessing who'll still be standing. That's settled: an order on someone the village sends packing is wasted, and it's up to the wolves to pay attention to the vote.

## Roles

The first release has four. Each is one row in a `ROLES` table in `shared/werewolf.ts` with its side, night action, team chat and card text, the way `GROUND` and `AIR_DOODADS` work.

| Role | Side | Night | How it feels |
| --- | --- | --- | --- |
| Villager | Village | — | Listen, argue, vote. Most people, most games. |
| Wolf | Wolves | Choose a villager with the other wolves | Win the argument while knowing the answer. |
| Seer | Village | Learn whether one player is a wolf | Know things you can't prove, and decide when to say them. |
| Doctor | Village | Protect one player | Guess where the wolves will strike. |

How many of each comes from the player count, by rule, not by a hand-written table:

- wolves: `floor((players + 1) / 4)`, so 1 wolf for 5–6 players, 2 for 7–10, 3 for 11–14, 4 for 15–16
- a seer from 5 players, a doctor from 7
- everyone else is a villager

Later roles go in the same table: the hunter (takes someone with them), the witch (one save, one poison), masons (villagers who know each other), and the jester (wins by being voted out). Each needs a rules row, a card and tests, and nothing else in the engine should name a role.

## The two speeds

| | Evening game | Slow game |
| --- | --- | --- |
| Day | `60 s + 20 s × living players`, capped at 5 minutes | Exactly 24 hours, dusk to dusk |
| Night | 45 seconds, played out (never under 15 once everyone has acted) | None: orders are given by day and resolved at dusk |
| Last words | 15 seconds | — (they can post in the graveyard instead) |
| Where people talk | Speech bubbles in the room, plus the game panel | The game's message board, kept with the game |
| How the news arrives | The narrator, live in the room | A letter in your post at dusk |
| Presence | Must be in the room | Join in the room, then play from anywhere |
| Going quiet | Wandered off after the reconnect grace | Two days without a vote in a row: the narrator sends them home (role revealed) |
| Length, 8 players | About 25 minutes | About a week |

**Slow-game dusk is a fixed clock time** chosen by the host (for example 21:00 in their time zone), and every deadline is shown in each player's own time. With no night to wait through, the post goes out and the next day starts at the same moment every day, which is what makes asynchronous play bearable.

All the numbers above are rules constants (`WEREWOLF_TIMINGS` in `shared/werewolf.ts`), and the card and every "closes in…" label are written from them.

Later: a 48-hour day for very slow groups, and pausing over a weekend.

## Talking

The game has its own channels, separate from room chat:

- **Village:** living players, by day. In an evening game this is room chat for players: what they say shows as speech bubbles and in the panel. At night, living players can't post in it.
- **Wolves:** the wolves, any time. In a slow game this is where they agree the day's order, next to each wolf's current pick.
- **Graveyard:** players who've left. They can talk to each other and read the village, but never post to the living.
- **Spectators** read the village channel and the narrator, and never see a role until the end.

In a slow game, channels are saved with the game, so someone who signs in at lunchtime can read the morning's argument. Messages go through the same filter and rate limit as chat (`filterText`, `limits.chat`).

**Blocking.** A game where one player can't see another's messages doesn't work. A player can't join a game with someone they've blocked or who has blocked them; the join is refused without saying who. Blocking someone mid-game takes effect when the game ends. A kick or report still works mid-game, and a kicked player is removed from the game as if they'd gone quiet.

The host is a player, not a referee. The narrator is the server, so the host never sees roles and has no special powers once the game starts, except to end it for everyone.

## In the room

Evening games are staged in the world, so the room itself tells the story:

- **Night falls** for the players: the room takes the night lighting (the same local override the debug time pin uses) and lamps glow. Wolves see each other's eyes catch the light; everyone else just sees dark.
- **Votes show** as a small token over each voter's head naming their pick, with a count over the most-voted player. Labels face the camera, so they read from all four views.
- **Players who've left** stay in the room as faint, see-through figures who can't chat into the village.
- **A chip on the room card** ("Werewolf · day 2 · 1:40") shows the phase and the time left, and opens the panel. Later, a noticeboard piece (about 1.5 tall, so it never needs to fade) could stand in the room for the game.
- **The panel** carries everything the room shows, so the game is fully playable without the 3D view: the day and deadline, the living, the votes, your role card, your night choice and the channels. It follows the board games' accessibility rules: keyboard navigation and a text summary of each change ("Bea voted for Dunbar. 4 of 7 votes needed.").

Slow games use the chip and the panel; there's no staging, because people won't be there at the same time.

## The post

Slow games tell people what happened by letter. Every home gets a letterbox, and the post is built as a general feature, so other parts of the game can use it later (gifts, kudos, moving notices).

- **Where it arrives.** Letters come through your home's front door and land on the mat inside it: a small stack of envelopes on the floor by the door, flat enough to read from all four views and part of the room, not furniture, so it can't be moved or sold. Homes without a front door of their own (annexes) don't get one; your post always goes to your home.
- **Reading it anywhere.** An envelope on the HUD shows how many letters are unread, and opens the same post from any room, so nobody has to go home to keep up with a game. At sign-in, a toast says how many letters are waiting.
- **What a slow game sends:**
  - **Your role,** when the game starts: your card, what you can do and how to win. A wolf's letter names the other wolves.
  - **The dusk letter,** every day, to every player in the game: who the village sent packing, who was taken (or that nobody was), roles revealed if the game shows them, and how many are left. Players with orders get their own lines in it: the seer's answer, the doctor's "your patient was safe" or "quiet night".
  - **A reminder,** an hour before dusk (`REMINDER_MINUTES`), only to living players who haven't voted or given their order yet.
  - **The result,** with every role and the whole game's orders, night by night.
- **Private by design.** A letter is addressed to one player and holds only what `viewFor` allows that player, worked out when it's sent. The seer's answer is in the seer's letter and nowhere else.
- **Kept.** Letters are saved, marked read when opened, and kept until the player throws them away, or `POST_KEEP_DAYS` after the game ends.

Since then the post has grown beyond the game: players write letters and postcards to each other by name, and pin them to a Pinboard in their room (AGENTS.md, "Werewolf and the post"; `tests/post.test.ts`). Opt-in web push or email ("a letter has arrived") could come later, but needs a consent screen, a way to stop and a privacy note, so it's a separate piece of work.

## Rewards

- Keepsakes for counted wins on either side: the Harvest Moon Lamp for the first, then the Night Watch Lantern at 5, the Seer’s Crystal at 10 and the Moonlit Weathervane at 50 (`WEREWOLF_MILESTONES`). Each player’s total is saved as `werewolfWins`, and each label quotes its milestone.
- Only games with at least `WEREWOLF_MIN_PLAYERS` distinct accounts that reached a second day count, so a host can't farm keepsakes with an empty lobby.
- Nothing for losing, going quiet or games ended by the host. Paid through `grant()` with a receipt keyed by the game, as the board tables do.

## How it's built

- **`shared/werewolf.ts`**: rules constants, the `ROLES` table, `dealRoles(players, rng)`, and a pure engine: `step(game, event, now, rng) → game`. Events are `join`, `start`, `vote`, `act`, `say`, `tick`, `leave`, `quiet`. `act` is a night action in an evening game and an order in a slow one; both go through one `resolveNight(game, orders, rng)`, so the night's rules are written once. A slow game's dusk is `resolveVote` then `resolveNight`, with win checks after each. The engine never reads the clock or `Math.random` itself, so every game can be replayed in a test.
- **`viewFor(game, userId)`** is the only function that turns a game into what a client sees. It strips every role, wolf message and night choice the viewer isn't entitled to. Nothing else sends game state.
- **`server/werewolf.ts`**: a `WerewolfHall` class shaped like `BoardTables`. Games live in a `werewolf_games` table (JSON with a revision) and messages in `werewolf_messages`. Each change runs through `step`, is saved, then sent. Actions carry an action ID and the revision they expect, so a retry returns the same answer and a stale action gets a fresh snapshot.
- **Deadlines** are absolute timestamps on the game. The server's once-a-second tick sends a `tick` to any game past its deadline. After a restart, overdue phases resolve in order, so a slow game whose server was down overnight catches up correctly.
- **Protocol** (`shared/protocol.ts`): requests `werewolf.host`, `.join`, `.leave`, `.start`, `.vote`, `.act`, `.say`, `.view`, `.list`, `.end`; pushes `werewolf.state` (a per-viewer `viewFor`) and `werewolf.message`. Only "a game is running here" goes room-wide.
- **The post** (`shared/post.ts`, `server/post.ts`): a `post` table (id, recipient, sender kind, subject, body as structured lines rather than free HTML, a link to the game, sent, read). Requests `post.list`, `post.read`, `post.discard`; a `post.arrived` push with the unread count. The engine returns the letters a step produces, and the server saves them in the same transaction as the game, so a restart can't lose or duplicate a dusk letter. The doormat stack is drawn by the world at the home's front door (`doorTile`), from the unread count in the snapshot.
- **Listing**: `shared/minigames.ts` gets a party-game listing with a seat range, as the table-games plan describes for multi-seat games, and `card()` writes the rules text from the constants.
- **Client**: `client/src/games/werewolf.ts` for the panel, registered in `client/src/games/registry.ts`, and a small staging layer (`client/src/games/werewolfStage.ts`) for night, vote tokens and faint figures.
- **Words** follow `docs/house-style.md`. The narrator is warm, a bit wry, and never gory: people are "taken in the night" and "sent packing" by the village. One in-joke per screen at most, and none on the role card, which has to be clear to a first-timer.

## Build order

Steps 1 to 5 are built. Left for later: the noticeboard piece, making the doormat stack clickable (the HUD envelope opens the post for now), listing running games on the "where to?" panel, and step 6.

1. **The engine and its tests.** Dealing, the phases, votes and ties, night actions, both win conditions, going quiet. No UI.
2. **Evening games in one room.** Lobby, panel, room chat as the village channel, the wolves' channel, persistence and reconnect. Two to five real clients in a Common Room should play a whole game.
3. **Staging.** Night lighting, vote tokens, faint figures, the room chip. Checked from all four views.
4. **The post.** The table, the HUD envelope, the doormat stack, and the letters, on their own first so they can be tested without a game.
5. **Slow games.** Orders, dusk resolution, dusk times and time zones, saved channels, letters and reminders, quiet players, restart catch-up.
6. **More roles, push or email, very slow days.**

## What the tests check

`tests/werewolf.test.ts`, built on the fixtures in `tests/helpers.ts` (`signIn`, `addPlayer`):

- the deal follows the rule for every player count from 5 to 16, and nobody's role reaches another client (`viewFor` for every viewer, in every phase)
- a majority ends the day, a tie sends nobody, and voting for nobody counts
- the doctor's save, the no-repeat rule, and the seer's answer
- wolves win at parity, the village when the last wolf goes, checked after night and day departures
- an evening player who leaves the room goes quiet; a slow player who misses two votes is sent home
- at a slow dusk the vote runs before the night: orders from or aimed at the player sent packing are dropped, and the win check runs between the two
- orders stay sealed from everyone but their giver (and fellow wolves), and can be changed until dusk
- each dusk sends exactly one letter per player, each holding only what that player may know; a reminder goes only to those who haven't acted
- a deadline missed while the server was down resolves correctly at start-up, and its letters go out once
- a duplicate action is applied once, and a stale one gets a snapshot
- blocked pairs can't share a game
- the keepsake pays once, only for a counted game

Each new test should fail against broken code before it's trusted, as with the rest of the suite.

## Decisions for the host of the project

- **Name and theme.** "Werewolf" is the folk name and fits the villages. Places could re-skin it later (smugglers by the sea, a ghost in the market town) with the same rules.
- **Reveal on leaving.** On by default; off makes for a harder game.
- **Graveyard reading the wolves.** Off here, to stop the dead tipping off the living through other apps in a week-long game. Many groups like it on for evening games.
- **Notifications outside the game.** The post covers people who sign in. Push or email would bring people back who don't, and is the biggest piece of work that isn't the game itself.
