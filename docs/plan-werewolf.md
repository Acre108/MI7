# Werewolf in a location

A party game for 5 to 16 players, hosted in a place they can all walk into. Every night the wolves carry off a villager. Every day the village argues, votes, and sends someone packing. The village wins when the last wolf is gone, and the wolves win when they're as many as everyone else.

It runs at two speeds, chosen by the host:

- **An evening game** plays out in minutes, with everyone in the room together, like the board games.
- **A slow game** gives each day a real 24 hours, so people can play around work and time zones, and check in once or twice a day. There's no night to wait through: night orders are given during the day, and at dusk the results run all at once and arrive by post.

Both speeds share one rules engine. Only the clock, the presence rules, whether night is played or just resolved, and the way people hear the news change.

## Where it's played

A game belongs to a room. The host starts it from the Play panel while standing in a room they own (home, garden, upstairs) or a shared place where hosting is allowed: a Common Room, the Court, or the Roof Terrace. The room's `capacity` caps the seats, so a 12-capacity flat can't host 16.

- **Evening game:** players must be in the room to join, to start, and to stay in. Leaving, or a disconnect longer than the reconnect grace (`WEREWOLF_RECONNECT_SECONDS`, the same two minutes the board tables use), means you've wandered off: you stop voting, and your night action is skipped. You aren't replaced, and your role stays secret.
- **Slow game:** the room is the game's home. You join a slow game in its room, and after that you can play it from anywhere through the game's panel, your post, or Play. A chip on the room card shows the game to anyone who walks in.

The “Where to?” panel lists lobbies and games in progress at rooms you can visit. It puts sign-ups first. Pick a room to travel there and open the game panel. Joining still happens in the room.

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

## Roles in the original setup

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

## Phalla roster

The expanded setup follows the Penny Arcade Phalla brief. Hosts can choose **Phalla** in the Werewolf panel for an evening or a slow game. The opening setup has 8–16 seats, capped by the room. It deals the original four roles, a Vigilante with one shot, a Bus Driver (two from 12 seats) and the Bomb modifier on one Vanillager. Saves carry their setup, and older saves use Classic.

Both Phalla speeds start on Day 1. The day stays open until its deadline even if a vote reaches a majority. Evening Phalla keeps last words and a short, fixed night while the nominations are sealed. Slow Phalla resolves the whole batch at dusk and sends the results by post. The vote can eliminate a Bomb before ordinary night orders resolve, so Phalla checks victory after the night and its reactions. When nobody survives, nobody wins.

The advanced setups start at 12 seats. **Intrigue** deals Masons, investigations and counter-investigations. **Rivals** adds the Serial Killer, Survivor, Jester and Paranoid Gun Owner. **Cult** adds recruitment and a private Cult proboard. The role and modifier mix varies by setup. Taken together, the hostable setups cover the roster below.

### Village

| Role | Ability |
| --- | --- |
| Vanillager | Discusses and votes. |
| Seer | Checks one player’s apparent alignment each night. |
| Guardian | Protects one player against night kills. The proposed default disallows protecting the same player on consecutive nights. |
| Vigilante | Attempts one night kill when their setup’s shot limit or other conditions allow it. |
| Mason | Starts with confirmed Village Masons in a private proboard. |
| Roleblocker | Prevents a targeted player from using their night ability. |
| Tracker | Learns whom the targeted player visited that night. |
| Watcher | Learns who visited the targeted player that night. |
| Bus Driver | Swaps two players as destinations for incoming night actions. |

Tracker and Watcher are separate roles with separate reports.

### Mafia

| Role | Ability |
| --- | --- |
| Goon | Participates in the Mafia proboard and the faction’s shared nightly kill. |
| Godfather | Appears Village to the Seer. |
| Rolecop | Learns a target’s role or ability, according to the setup. |
| Framer | Makes a Village target appear Mafia to the Seer for that night. |
| Janitor | Conceals the role and alignment of the victim of a Mafia kill in public narration. |

### Neutral and third-party roles

| Role | Ability and win condition |
| --- | --- |
| Serial Killer | Attempts one kill each night and wins by reaching the setup’s final survivor condition. |
| Survivor | Wins by remaining alive through the end of the game, alongside any other qualifying winners. |
| Jester | Wins by being eliminated in the village vote. |
| Cult Leader | Recruits a target into the Cult each night. The setup defines recruitment eligibility and how the Cult wins. |

### Modifiers

Modifiers can attach to roles and have their own state, such as whether a one-use defence has been spent.

| Modifier | Effect |
| --- | --- |
| Miller | A Village player who appears Mafia to the Seer. |
| Bulletproof | Survives the first qualifying night-kill attempt. |
| Paranoid Gun Owner | Attacks anyone who targets them with a qualifying night action. |
| Bomb | Nominates a target every day and attacks that target if the vote or a kill eliminates them. A Bomb with no nomination for that day is a dud. |

## Phalla targeting and allegiance

### Night resolution

- **Nominate during the day.** Every Phalla ability that can need a target takes its nomination by day, even a reaction like Bomb that may never trigger. Players can change nominations until the day closes. A missed nomination expires at dusk and the ability fizzles. There is no targeting prompt at night or on death. Both speeds use the same rule. Record the ability, acting player, nominated targets and any faction authorising it. Each ability declares its target count, legal targets and charges. A Bus Driver nominates two distinct players. A faction kill has one carrier, so tracking, blocking and retaliation can identify who made the visit.
- **Resolve the vote, then redirects.** A player eliminated by the vote loses their ordinary night orders. Their Bomb can still trigger from that day's nomination. Resolve swaps as a batch. If one player has two different swap partners, every swap involving that player fizzles. Independent swaps still work. Two orders for the same pair count as a single swap. Each subsequent targeted effect uses its redirected destination once.
- **Resolve the other effects together.** Protection and a kill landing on the same player are simultaneous, and protection wins. A resolve-time conflict that makes an effect impossible cancels that effect. For example, a player who dies in the batch cannot be recruited. In the first resolver pass, recruitment also fizzles if the recruiter dies in that batch. A same-night death can still leave a simultaneous attack in play. Keep the effective target and the visit separate from the effect, so a Watcher can see an attacker visit a protected player.
- **Resolve Bombs from their sealed nominations.** Apply the same redirect to a Bomb's nominated target and skip the attack if the target has already been eliminated. A night's protection applies to Bomb attacks in that resolution. Chain reactions run until there are no further deaths. Each Bomb fires at most once per elimination. Check faction victory after any reactions that the elimination triggered.
- **Give each elimination a source.** Keep the credited actor, ability, faction and whether the elimination came from a vote, attack or reaction. Draft reports from the resolved records, with only the information each viewer is entitled to. Janitor changes the public reveal for a qualifying Mafia kill. The private elimination record remains available for rules and any end screen that the setup permits.

Classic and Phalla use the shared resolver. Phalla checks the Guardian’s repeat limit at nomination and again against the redirected destination. A Vigilante spends their shot when the attack reaches a living target, even if protection stops it. After redirects, a circular chain of blocks fizzles. In a chain without a cycle, a blocked blocker loses their block. A successful swap visits both original nominees, and another successful order visits its redirected destination. Trackers, Watchers and the Paranoid Gun Owner read those visits. Reactions create attacks without new visits. Guarding stops every attack in the batch before Bulletproof is considered. Bulletproof absorbs one attack per game, so a second simultaneous attack can still kill.

### Allegiance and information

- Track role, current faction, modifiers, private channel membership and win condition independently. An investigation’s apparent alignment is computed for that result. Godfather, Miller and Framer can affect a Seer without changing faction, the Rolecop’s role result or who can use the Mafia proboard.
- A Cult Leader can recruit a Village player. They both have to survive the batch. The recruit keeps their role and abilities, joins the Cult proboard from the point they joined and loses the Mason proboard if they had it. Earlier letters and observations stay as they were. Private channels are checked both for reads and for new-message notifications.
- Framing applies to Village targets and takes precedence in a Seer report, Miller reads as Mafia and Godfather reads as Village. Rolecop gets the actual role. The Seer reads the Serial Killer and neutral roles as Independent, and an unmasked Cult member as Cult.
- Faction victory and personal wins are separate. Cult needs a majority, and the Mafia needs a strict majority while the Cult is present. The Serial Killer has to be the last player alive and keeps the game contested while they remain. The Jester earns a personal win on a successful village vote and the game continues. A Survivor wins alongside any other winners if alive when the game ends normally. The usual minimum seats and second-day rule still apply to keepsakes.
- Route game panels, private reports, letters and the result replay through viewer-specific projections. An unrevealed faction change, a suppressed Janitor reveal and the actual alignment behind a Seer result must stay out of public narration and spectator payloads.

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

Slow-game hosts can choose 24-hour or 48-hour days. They can also move deadlines that fall on a Saturday or Sunday in UTC to Monday at the chosen dusk. The timer shows the resulting deadline in each player’s local time.

## Talking

The game has its own channels, separate from room chat:

- **Village:** living players, by day. In an evening game this is room chat for players: what they say shows as speech bubbles and in the panel. At night, living players can't post in it.
- **Wolves:** the wolves, any time. In a slow game this is where they agree the day's order, next to each wolf's current pick.
- **Graveyard:** players who have left can talk privately to each other. The channel stays private after the result. During play they can read the village, and an evening game's last words still follow the usual timer.
- **Masons and Cult:** each has a private proboard. Joining the Cult restricts the new member’s history to messages posted after recruitment.
- **Spectators** read the village channel and the narrator, and never see a role until the end.

In a slow game, channels are saved with the game, so someone who signs in at lunchtime can read the morning's argument. Messages go through the same filter and rate limit as chat (`filterText`, `limits.chat`).

**Role bets.** Once a player leaves, the Graveyard tab lets them guess each other player's starting role while that role is hidden from them. They can replace or withdraw a guess until the role is revealed or the game ends. Bets are saved privately and awards are local to the graveyard. Each correct guess earns a point. A completed game shows the scoreboard to players who left, and a cancelled game closes without scores.

**Blocking.** A game where one player can't see another's messages doesn't work. A player can't join a game with someone they've blocked or who has blocked them; the join is refused without saying who. Blocking someone mid-game takes effect when the game ends. A kick or report still works mid-game, and a kicked player is removed from the game as if they'd gone quiet.

The host is a player, not a referee. The narrator is the server, so the host never sees roles and has no special powers once the game starts, except to end it for everyone.

## In the room

Evening games are staged in the world, so the room itself tells the story:

- **Night falls** for the players: the room takes the night lighting (the same local override the debug time pin uses) and lamps glow. Wolves see each other's eyes catch the light; everyone else just sees dark.
- **Votes show** as a small token over each voter's head naming their pick, with a count over the most-voted player. Labels face the camera, so they read from all four views.
- **Players who've left** stay in the room as faint, see-through figures who can't chat into the village.
- **The room card and noticeboard.** The room chip shows the phase and time left and opens the panel. While a game is live, a small noticeboard beside the entrance also opens it. Showroom rooms support `&werewolf` to preview the board.
- **The panel** carries everything the room shows, so the game is fully playable without the 3D view: the day and deadline, the living, the votes, your role card, your night choice and the channels. It follows the board games' accessibility rules: keyboard navigation and a text summary of each change ("Bea voted for Dunbar. 4 of 7 votes needed.").

Slow games use the chip and the panel; there's no staging, because people won't be there at the same time.

## The post

Slow games tell people what happened by letter. Every home gets a letterbox, and the post is built as a general feature, so other parts of the game can use it later (gifts, kudos, moving notices).

- **Where it arrives.** Letters come through your home's front door and land on the mat inside it: a small stack of envelopes on the floor by the door, flat enough to read from all four views and part of the room, not furniture, so it can't be moved or sold. Homes without a front door of their own (annexes) don't get one; your post always goes to your home.
- **Reading it anywhere.** Click the stack at home to open your post. The envelope on the HUD shows how many letters are unread and opens the same post from any room. At sign-in, a toast says how many letters are waiting.
- **What a slow game sends:**
  - **Your role,** when the game starts: your card, what you can do and how to win. A wolf's letter names the other wolves.
  - **The dusk letter,** every day, to every player in the game: who the village sent packing, who was taken (or that nobody was), roles revealed if the game shows them, and how many are left. Players with orders get their own lines in it: the seer's answer, the doctor's "your patient was safe" or "quiet night".
  - **A reminder,** an hour before dusk (`REMINDER_MINUTES`), only to living players who haven't voted or given their order yet.
  - **The result,** with every role and the whole game's orders, night by night.
- **Private by design.** A letter is addressed to one player and holds only what `viewFor` allows that player, worked out when it's sent. The seer's answer is in the seer's letter and nowhere else.
- **Kept.** Letters are saved, marked read when opened, and kept until the player throws them away, or `POST_KEEP_DAYS` after the game ends.

Since then the post has grown beyond the game: players write letters and postcards to each other by name, and pin them to a Pinboard in their room (AGENTS.md, "Werewolf and the post"; `tests/post.test.ts`). When the server has a Resend sender configured, **Your post → Email alerts** lets a player opt in by verifying an address and turn alerts off at any time. The mail queue is saved with Werewolf letters and sends a generic alert with the game link. Roles, orders and results stay in the authenticated post. [Resend send API](https://resend.com/docs/api-reference/emails/send-email) · [Retry idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys)

## Rewards

- Keepsakes for counted faction and personal wins include the Harvest Moon Lamp for the first, then the Night Watch Lantern at 5, the Seer’s Crystal at 10 and the Moonlit Weathervane at 50 (`WEREWOLF_MILESTONES`). Each player’s total is saved as `werewolfWins`, and each label quotes its milestone.
- A separate lifetime total (`werewolfCorrectGuesses`) awards Ghost in a Jar at 5, Graveyard Abacus at 15 and Midnight Bell at 50 correct starting-role guesses. Games count when they finish and reach Day 2. Only guesses after a vote or night elimination earn keepsakes. The result settles both tracks together, and the Werewolf panel shows both totals. Credit begins with games settled after the reward track was added.
- Only games with at least `WEREWOLF_MIN_PLAYERS` distinct accounts that reached a second day count, so a host can't farm keepsakes with an empty lobby.
- Nothing for losing, going quiet or games ended by the host. Paid through `grant()` with a receipt keyed by the game, as the board tables do.

## How it's built

- **`shared/werewolf.ts`**: rules constants, the `ROLES` table, `dealRoles(players, rng)`, and a pure engine: `step(game, event, now, rng) → game`. Events are `join`, `start`, `vote`, `act`, `say`, `tick`, `leave`, `quiet`. `act` is a night action in an evening game and an order in a slow one; both go through one `resolveNight(game, orders, rng)`, so the night's rules are written once. A slow game's dusk is `resolveVote` then `resolveNight`, with win checks after each. The engine never reads the clock or `Math.random` itself, so every game can be replayed in a test.
- **`viewFor(game, userId)`** is the only function that turns a game into what a client sees. It strips every role, wolf message and night choice the viewer isn't entitled to. Nothing else sends game state.
- **`server/werewolf.ts`**: a `WerewolfHall` class shaped like `BoardTables`. Games live in a `werewolf_games` table (JSON with a revision) and messages in `werewolf_messages`. Changes are saved before players are told. The game panel sends the revision it sees with each move. A repeated or stale revision returns a fresh snapshot. Chat posts carry a separate action ID that the database accepts once.
- **Deadlines** are absolute timestamps on the game. The server's once-a-second tick sends a `tick` to any game past its deadline. After a restart, overdue phases resolve in order, so a slow game whose server was down overnight catches up correctly.
- **Protocol** (`shared/protocol.ts`): requests `werewolf.host`, `.join`, `.leave`, `.start`, `.vote`, `.act`, `.say`, `.view`, `.list`, `.end`; pushes `werewolf.state` (a per-viewer `viewFor`) and `werewolf.message`. Only "a game is running here" goes room-wide.
- **The post** (`shared/post.ts`, `server/post.ts`): a `post` table (id, recipient, sender kind, subject, body as structured lines rather than free HTML, a link to the game, sent, read). Requests `post.list`, `post.read`, `post.discard`; a `post.arrived` push with the unread count. The engine returns the letters a step produces, and the server saves them in the same transaction as the game, so a restart can't lose or duplicate a dusk letter. The doormat stack is drawn by the world at the home's front door (`doorTile`), from the unread count in the snapshot.
- **Listing**: `shared/minigames.ts` gets a party-game listing with a seat range, as the table-games plan describes for multi-seat games, and `card()` writes the rules text from the constants.
- **Client**: `client/src/games/werewolf.ts` for the panel, registered in `client/src/games/registry.ts`, and a small staging layer (`client/src/games/werewolfStage.ts`) for night, vote tokens and faint figures.
- **Words** follow `docs/house-style.md`. The narrator is warm, a bit wry, and never gory: people are "taken in the night" and "sent packing" by the village. One in-joke per screen at most, and none on the role card, which has to be clear to a first-timer.

## Build order

Steps 1 to 5 are built, along with the clickable doormat and running games on “Where to?”. Phalla hosting, daytime nominations and the opening setup are playable.

1. **The engine and its tests.** Dealing, the phases, votes and ties, night actions, both win conditions, going quiet. No UI.
2. **Evening games in one room.** Lobby, panel, room chat as the village channel, the wolves' channel, persistence and reconnect. Two to five real clients in a Common Room should play a whole game.
3. **Staging.** Night lighting, vote tokens, faint figures, the room chip. Checked from all four views.
4. **The post.** The table, the HUD envelope, the doormat stack, and the letters, on their own first so they can be tested without a game.
5. **Slow games.** Orders, dusk resolution, dusk times and time zones, saved channels, letters and reminders, quiet players, restart catch-up.
6. **Phalla foundations.** Classic and Phalla share the resolver. The opening setup persists faction separately from role and adds daytime nominations, Vigilante, Bus Driver and Bomb.
7. **Expanded Phalla roles.** Intrigue, Rivals and Cult are hostable builds of the full roster. The role interactions and private channels have automated tests. Human balance playtests at several seat counts remain.
8. **Room, schedule and alerts.** The noticeboard, longer slow days, weekend deadline option and verified opt-in email are implemented. An operator has to configure the mail sender before real delivery can be checked.

## Follow-up for forum-style Phalla

The rules card, vote history, dusk recap, postgame breakdown and beginner setup are implemented. The beginner deck still needs a full game with new players to check its balance and onboarding.

Start with slow Phalla. A player arriving after dusk should be able to read what happened, see how the vote moved, and decide what to ask or do today. The host should be able to explain the rules from the lobby. The finished game should give everyone a shared account to discuss.

### 9. Give each setup a public rules card

Put a **Rules** button in the host picker, lobby and running game panel. Show the seat range, the ruleset and speed, daylight and dusk timing, plurality and ties, when nominations close, what deaths reveal, and each faction or personal win condition in play. Give the resolution order in a few plain lines, including the vote, redirects, simultaneous effects and reactions. Include the local dusk time and any weekend skips in the running game. Summarise the house rules on claims and contact with eliminated players. Players can explain what they learned in their own words, and private messages and screenshots stay outside the game as proof.

Generate the card from shared setup metadata and rule definitions so the host picker and game panel agree. The card for an open setup lists each role and count. A setup that keeps its deck uncertain lists only the information the host agreed to publish. Snapshot the public rules with new games. For older saves, display the rules that their saved setup and speed actually use. [Critical Failures hosting guide](https://web.archive.org/web/20250117111316id_/https://forums.penny-arcade.com/discussion/182712/cf-phalla-signup-list) · [The End Cult rules](https://web.archive.org/web/20240715121048id_/https://forums.penny-arcade.com/discussion/250375/phalla-phallakinetic-the-end-cult-night-6-end)

### 10. Keep a public vote history

Record each accepted change to a public vote with the day, voter, previous choice, new choice and server time. Give changes a stable sequence so simultaneous timestamps still display in the right order. Use a **Votes** panel with today's tally at the top, a recent-change list and a day selector. At close, freeze the count used by the resolver and show the outcome, including ties and votes for nobody. Reopening a saved game restores the same timeline. For games that predate the log, display the votes recorded since the log began.

Record changes in the same commit as the vote. Repeated submissions of the same vote and stale requests create no extra entries. The public history carries votes only. Nominations, team choices and the time someone submitted a private order remain private. [The Phalliad voting rules](https://web.archive.org/web/20220519030729id_/https://forums.penny-arcade.com/discussion/16429)

### 11. Give dusk its own public recap

Give each completed round a short heading, a sentence of original Pebble Court narration and a plain account of the vote, departures and any information the setup reveals. Keep the newest recap beside the next deadline. Use the same public account in the slow-game dusk letter, followed by the recipient's private reports. A locked deadline and a published recap are separate states the screen can explain.

Build the recap from one saved, viewer-safe resolution record in `shared/werewolf.ts`. Use `viewFor` for the game panel and the same public projection for post. Covers, hidden reveals and quiet nights should read naturally without implying whether a blocked attack, a guard or a missing order caused the outcome. Write copies in the [house style](house-style.md). [A Vanilla Phalla’s daily narration](https://web.archive.org/web/20241207172156id_/https://forums.penny-arcade.com/discussion/243442/a-vanilla-phalla-game-over-mafia-victory)

### 12. Add a postgame breakdown

On a normal finish, show the faction and individual winners, the dealt roles and modifiers, and any allegiance changes. Build a day-by-day replay with each frozen vote tally and the important orders and outcomes. For a redirected or cancelled order, show the submitted target, the final target if the effect reached one, and the reason it fizzled. Reveal these details only after the finish. Keep private chat transcripts out of the public replay. If a host calls the game off, show the cancellation and the public record. Existing saves can show the events they already recorded.

Capture the structured resolution details from the shared night resolver, including outcomes that changed a vote, kill, protection or allegiance. Put the breakdown next to the final narration and link to it from the result letter. [A Vanilla Phalla postgame](https://web.archive.org/web/20241207143933id_/https://forums.penny-arcade.com/discussion/243442/a-vanilla-phalla-game-over-mafia-victory/p10)

### 13. Playtest an open beginner setup

Start with a proposed 8–10-seat slow setup. Deal two Goons, one Seer, one Guardian and one one-shot Vigilante, with Vanillagers filling the other seats. Publish the exact counts for the chosen player count and keep the individual deal private. Start on Day 1, use a fixed dusk and keep the nomination window open until the deadline. Keep the first-session guidance short. Show how to vote, how to nominate, where the recap lands and what information a player may share. Use the postgame for coaching, when everyone can see the same record.

Pilot it with new players before treating the deck as balanced. Check whether players can find the deadline and explain their options, whether people who miss a check-in can recover from the public record, and whether the Vigilante and Guardian have useful choices at each seat count. Review when the game was effectively decided and whether players could see why. [Alien Invasion beginner mini](https://web.archive.org/web/20250122084657id_/https://forums.penny-arcade.com/discussion/170702/newbie-mini-phalla-alien-invasion-mafia-victory)

Before shipping, replay a vote change, a tie, a redirected kill and a suppressed reveal through both the panel and post. Check views as a living player, an eliminated player and a spectator before and after the result. Restart across dusk and confirm there is one recap, one letter per recipient and the same frozen tally. Check keyboard access, a narrow screen and timers in different time zones. Run `npm test` and the production build, then play one complete beginner game with people.

## One-off keepsakes for role interactions

All 15 keepsakes can be earned in Phalla. **Catalogue → Werewolf keepsakes** shows the unlock condition and whether you own the piece. Each model can be turned through four angles.

Each player can earn each piece once, whether their side wins or loses. The game must reach Day 2 and meet its setup’s minimum seat count. The server awards keepsakes at final settlement. Players can earn them after elimination, or for an interaction that resolved before they went home.

| # | Keepsake | Who earns it and when | Where to exercise it |
|---|---|---|---|
| 1 | **Crossed Routes** · crossed brass route signs | Each Bus Driver whose valid swap fizzles because two different partners were nominated for the same player. Count distinct partners among swaps that were otherwise eligible. | Phalla with two Bus Drivers |
| 2 | **Return to Sender** · rubber stamp and ink pad | The Bus Driver whose swap redirects a Roleblocker’s order back onto the Roleblocker, creating a circular block that fizzles. | Intrigue or Cult |
| 3 | **Bus Crash** · two doors on a miniature street | The Bus Driver whose swap redirects the Mafia’s shared kill onto a Mafia member and the redirected kill lands. Use the victim’s allegiance at the start of resolution. | Phalla |
| 4 | **Double Cover** · a pair of umbrellas on a stand | The Guardian who protects another player from at least two attacks in the same night. Both attacks must reach the protected target and be stopped by that protection. | Phalla or Rivals |
| 5 | **Red Signal** · a tabletop stop lamp | The Roleblocker whose effective block stops the chosen carrier of the Mafia’s shared kill. A tied Mafia nomination or a blocked Roleblocker earns nothing. | Intrigue or Cult |
| 6 | **The Long Way Round** · a tray of clay footprints | The Tracker whose report includes a visit that really reached a different player because of a swap. The tracked player must make the visit after redirects and blocks resolve. | Intrigue or Cult |
| 7 | **Two at the Window** · brass binoculars | The Watcher whose report includes both the Mafia kill carrier and a distinct Village visitor at the same target on the same night. Count actual visits, even if a guard stops the kill. | Intrigue or Rivals |
| 8 | **False Portrait** · a miniature in a crooked frame | The Framer whose visit causes the Seer to receive a Mafia reading on a Village player who would otherwise have read as Village. A Miller already reading as Mafia earns no credit. | Intrigue or Cult |
| 9 | **Blank Nameplate** · an unengraved brass plaque | The Janitor whose order conceals the role of a victim taken by the Mafia kill in a game with role reveals enabled. | Intrigue with a Janitor, or Rivals |
| 10 | **Last Orders** · two pewter cups | The Serial Killer and Mafia carrier when their attacks land on each other in the same attack batch and both die. | Rivals |
| 11 | **One Dent** · a battered tin shield | The Bulletproof player whose shield absorbs an attack and who survives the rest of that night, including reactions. | Intrigue, Rivals or Cult |
| 12 | **Second Address** · a pair of enamel house numbers | The Bomb who was voted out, had nominated before dusk, and kills the redirected target with their retaliation. The Bomb must contribute to the lethal attack batch. | Phalla |
| 13 | **Mind the Step** · a crooked little doorbell | The Paranoid Gun Owner whose retaliation kills a visiting investigator. Use the visit that triggered the reaction to identify the investigator. | Rivals |
| 14 | **Unclaimed Invitation** · a sealed envelope on a tray | The attacker whose lethal hit prevents a valid Cult recruitment because the intended recruit dies that night. The Cult Leader survives, so the target’s death is what stopped it. | Cult |
| 15 | **Old Habits** · a reversible desk sign | The player who joins the Cult and successfully uses their original Seer or Tracker ability on a later night, receiving its report while aligned with the Cult. | Cult |

### Record and award

- Keep each piece’s catalogue ID and model when awards are enabled. Show the trigger and ownership in **Catalogue → Werewolf keepsakes** and link to the collection from the Werewolf game’s **Keepsakes** panel.
- Derive candidates from structured resolution outcomes in `shared/werewolfNight.ts` and `shared/werewolf.ts`. Reuse submitted and effective targets and the recorded outcomes for swaps, blocks, attacks and reactions. Link effective blocks to the orders they stopped, tie retaliation to the visit that caused it, and record enough attack-batch evidence to identify simultaneous kills. Capture allegiance at resolution, which effect changed an investigation, and who actually received an investigation or visit report. Use the same resolution in evening and slow games.
- Save candidate player and keepsake IDs with each resolved round on the server. Multiple Bus Drivers who submit the same successful pair can each earn credit for a resulting redirect. At final settlement, consider only candidates from that game and award each eligible player once. The existing collection and settlement transaction handle repeat triggers, restarts and payout alongside other Werewolf rewards.
- Show the recipient a short explanation with the day and interaction after the result. Until then, keep candidates out of recaps, letters, client views and notifications. Cancelled or abandoned games close without these rewards. Older completed games keep their existing rewards, and games already in progress can earn from rounds resolved after this feature is installed.

### Verification

Automated fixtures exercise all 15 triggers and near misses, including identical swap pairs, conflicting partners, a blocked carrier, protection before Bulletproof, a Bomb with no nomination and a recruit killed during resolution. A saved slow game exercises reward privacy and payout across restarts.

During human playtests, check whether any condition encourages deliberate team harm or prolongs a decided game. The beginner setup still needs a full game with new players, and external email delivery needs a configured sender.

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
- “Where to?” lists live games in other rooms the player can visit and skips blocked games
- the keepsake pays once, only for a counted game

Each new test should fail against broken code before it's trusted, as with the rest of the suite.

For Phalla, add fixtures that play the same set of orders in different submission orders and at both speeds. Cover redirected visits, blocked faction carriers, protected targets, competing attacks and one-use defences, chained reactions, conflicting investigation effects, and recruitment changing channel access. Assert exactly what each viewer and letter recipient sees, including after restart. Start with saved games from the original rules and check that they finish with the same results, letters and rewards.

## Decisions for the host of the project

Confirmed on 5 December 2026: the name, reveal on leaving and the graveyard setting stay as built.


- **Name and theme.** "Werewolf" is the folk name and fits the villages. Places could re-skin it later (smugglers by the sea, a ghost in the market town) with the same rules.
- **Reveal on leaving.** On by default; off makes for a harder game.
- **Graveyard reading the wolves.** Off here, to stop the dead tipping off the living through other apps in a week-long game. Many groups like it on for evening games.
- **Notifications outside the game.** Email is the opt-in channel for Werewolf post.
