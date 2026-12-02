# Games at the Common Room table

Two neighbours can sit down to Chess or Go. A third resident can watch the current match, or open a Dots and Boxes table and invite both neighbours to the next round. Start with public tables in each settlement's Common Room. The Play panel and the table in the room should open the same list of local matches.

## Sitting down

Reversi and Go can be played at any tagged table. A player in an adjacent seat chooses a game and sets out the board. A second player joins from another seat adjacent to the same table. The room shows the current pieces to everyone, and the flat board opens from the table or Play while seated. Standing up ends an active match. A disconnect reserves the chair for the same player to return to.

A resident picks a game and opens a table. The listing might read **Go · 9×9 · Bea is looking for a second player**. Anyone in the room can take an open seat. Show the rules before players ready up. Start when everyone is ready, with colours assigned at random. On a rematch, swap colours or rotate first player. Rematches require fresh consent.

Use a low table with a board visible from every side. Clicking it opens a flat, labelled board. Keep its orientation stable when the room camera turns. Chess players see their own pieces at the bottom. Go players share one coordinate system. Support keyboard navigation, tap-to-select, a visible last move, and a text turn summary such as “Bea played knight to f3. Your move.” Spectators can see the same position and move history. Closing the board returns the resident to the room and leaves their seat reserved.

## The games

### Chess for two

Offer one untimed game. Select a piece to see legal destinations, then select the square to move. Moving the king two squares castles when legal. Reaching the last rank opens a choice of queen, rook, bishop or knight before the move is sent. The result should explain the ending, for example “Draw by stalemate. Black has no legal move and is outside check.”

Use a pinned release of chess.js behind a small server adapter. Send the starting square, destination and optional promotion. Let the engine check pins, castling rights, en passant, checks and mate, and generate the move notation. Keep the initial position and accepted moves so reconnects retain repetition history. For the first release, publish casual draw rules on the card. Automatically draw on stalemate, engine-recognised insufficient material, threefold repetition or fifty moves by each side without a pawn move or capture. Also allow resignation and a draw agreed by both players. Expire an unanswered draw offer when its recipient moves. Automatic threefold and fifty-move draws are deliberate house rules. FIDE provides a claim procedure for these cases. [chess.js](https://github.com/jhlywa/chess.js/) · [FIDE Laws of Chess, articles 5 and 9](https://handbook.fide.com/chapter/E012023)

### Go for two

Open on a 9×9 board so new players can see a fight develop in one corner and finish a whole game together. Black plays first. Tap an intersection to preview a stone and confirm to place it. After a capture, briefly outline the intersections that have emptied. A player inspecting a chain can see its liberties, the empty neighbouring intersections that keep it alive.

Publish one house ruleset. Use area scoring, 6.5 compensation points for White, prohibited suicide, and positional superko. Store a grid and a set of exact previously reached grid encodings, starting with the empty board. For a placement, flood-fill orthogonally connected enemy chains beside the new stone. Remove each chain with zero liberties, then check the friendly chain. Reject suicide or a repeated grid before committing anything. Passes are always legal and bypass the repetition check.

Two consecutive passes open scoring. Either player can mark or unmark a whole dead chain on a preview. Editing clears both confirmations. Remove agreed dead stones on the preview, count each live stone and each empty intersection in a region bordered only by that colour, then add White's compensation. Mixed-border and borderless regions score zero. Show the coloured regions, neutral points and arithmetic to both players. Both must accept the same revision. Either can resume from the real board with its history intact, the pass count reset and the opponent of the last passer to move. This lets players settle a disputed group by playing it out.

### Three more boards

| Game | Seats | What a turn feels like | Rule implementation |
| --- | --- | --- | --- |
| Reversi | 2 | Place a disc and watch the enclosed lines flip. Corner ownership is easy for spectators to follow. | Start with the usual four centre discs on an 8×8 board. Scan eight directions from an empty square. Flip every uninterrupted opposing run closed by a friendly disc. Require at least one flip. Automatically skip a side with no move and explain the pass. When neither side can move, count discs and allow a tie. |
| Dots and Boxes | 2–4 | Add one edge. Closing a box puts your initial inside and earns another turn. One edge can claim two boxes. | Use a 5×5 grid of dots. Store each shared edge once. Inspect both neighbouring boxes after a move, award all newly completed boxes and keep the same player on turn if they scored. Finish when all 16 boxes have owners. Highest score wins, with shared first place on a tie. |
| Halma | 4 | Four neighbours start in opposite pairs of corners. Race your own pieces across the board while everyone else's pieces can serve as stepping stones. | Use a 16×16 board and four camps of 13 squares. Each turn is one adjacent step or a sequence of jumps over single pieces into empty squares in any of eight directions. Submit the whole path as one move. House rules forbid revisiting a landing square or leaving the target camp once entered. To prevent camping from blocking a win, a full target camp wins if it contains at least one arriving piece and all other occupants are pieces of that camp's starting player. First qualifying arrival wins. |

## Implementing a shared match

1. **Catalogue and entry points.** Add listings and rule-derived cards in `shared/minigames.ts`, game handlers through `server/minigames/index.ts`, and board launchers in `client/src/games/registry.ts`. Give multiplayer listings a seat range and a once-only keepsake for a first board win. Generate its label from that threshold. The table and Play entries use the same launcher. Use the standard room layout and furniture checks when placing the table.
2. **Seats and lifetime.** The current `SessionStore` keys ownership to one user and releases that user's game on disconnect. Extend the session lifecycle with a match store keyed by match ID and an index from user to occupied match. Keep solo disconnect behaviour intact. A table has a room ID, rules version, fixed seats, phase, revision, accepted actions and result. Authenticate the user and check room membership when sitting or watching. Joining the final seat and readying must each happen atomically. A resident may occupy one multiplayer seat at a time.
3. **Moves and delivery.** Add typed requests for opening, joining, readying, acting, watching and fetching a snapshot in `shared/protocol.ts`. A move carries a match ID, action ID and expected revision. Resolve the seat from the connection, validate turn and phase, and apply the game's rules on the server. Serialize changes per match. Persist the accepted action and new revision before acknowledging and broadcasting. A retry with the same actor and action ID returns its original acknowledgement. A stale revision gets the current snapshot. Send board updates to seats and room-authorized watchers. Only table presence and occupancy need a room-wide update.
4. **Leaving and returning.** Disclose a two-minute reconnect grace period before play. Persist its deadline and reclaim a seat by user ID. Pause play while a seat is disconnected. Expiry or walking out of the room closes an active match as abandoned, with no winner or prize. Explicit resignation ends a two-seat game as a forfeit. In a larger game, leaving ends the round for everybody. A waiting room releases a vacated seat immediately. Restore active matches from persisted state after restart and give present players a fresh reconnect window.
5. **Settlement.** Board wins qualify for the keepsake. Draws, forfeits and abandoned games pay nothing. Record the terminal revision and a pending reward for each eligible winner together, including tied first-place finishers in Dots and Boxes. Reuse the existing grant path with a durable per-user receipt keyed by match ID, saved with the inventory update. A retry or restart can then finish any pending grant exactly once.

## Build order and acceptance

**Built:** ✅ **Reversi**, which proved the shared table: two separate clients sit, play, refresh after a move and see the same result as a spectator. ✅ **Go**, with dead-stone marking, agreement and resuming, so two clients can disagree about dead stones, play on and settle the revised score. Go went in before Chess, out of the original order.

**Still to build, in this order:**
1. **Chess**, for its familiar draw and promotion interactions.
2. **Dots and Boxes**, to exercise three and four seats and consecutive turns.
3. **Halma**, reusing the four-seat table and path selection.

Use the existing fake-socket sign-in fixtures to test competing joins, an out-of-turn spectator action, duplicate submissions, reconnect during settlement and restart before a reward is delivered. Game fixtures should cover castling through check, en passant exposing the king, underpromotion, a ko recapture, capture before suicide checking, neutral Go regions, a forced Reversi pass, a double-box edge, and an illegal middle jump in Halma. Verify each new regression test fails against the broken behaviour. Run the full test suite and inspect the Common Room table from the door and centre at all four rotations.
