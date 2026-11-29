# Kudos and the work stand

The first version is implemented. The fixture mounts on a wall at waist height in the main home, where it leaves the floor clear. Its slot follows the home's doors and windows. The room card opens the same panel.

Configure in-game moderators with `CREATIVE_MODERATORS`, a comma-separated list of player IDs on the server. Reports go into the existing SQLite reports table with the published content attached. Moderators can remove cards and suspend posting from the stand. They can also remove a published design from its room inspection panel.

Every home gets a small stand where its resident can share work they make outside Pebble Court. A visitor who enjoys a drawing, essay or other piece can give its maker Kudos, even while the maker is offline.

## What a visit feels like

In her flat, Jo opens **My work** on the stand, chooses Substack, enters her publication address and adds a caption, “I draw one building on my walk each Sunday.” She previews the card as a visitor will see it, then publishes. She can edit or remove it later.

Sam opens the stand and sees Jo's caption and the destination domain. **Read on Substack** opens the publication in a separate tab. Back in the flat, Sam chooses **Give Jo 1 Kudos**. The button changes to **Given this week**, and his allowance drops from five to four. Opening the link is optional. On her next visit to her stand, Jo sees “You received 1 Kudos this week” and her earned balance.

## What Kudos are worth

These are proposed playtest values. Keep the allowance, gift size, recipient limit and reward prices in shared rules so the panel and server agree.

| Rule | First playtest |
| --- | --- |
| Weekly allowance | Each player starts the week with 5 Kudos to give. New players get the full current allowance. Unused gifts expire on Monday at 00:00 UTC. Show the reset in the player's local time. |
| Giving | Give 1 at a time, once per maker per week across all their cards. A player can thank the same maker again next week. Only another player's published card accepts gifts. |
| Receiving | Each successful gift adds 1 earned Kudos to the maker's balance. Earned Kudos carry over. Editing a card, taking it down or moving home preserves the gift. |
| Spending | For the playtest, offer an optional brass finish for the work stand at 5 earned Kudos. Buying it spends the earned balance once and unlocks it permanently. Keep the free stand equally functional. |

Only earned Kudos buy rewards. Weekly gifts can neither be spent by their holder nor replenished from earnings. Keep Kudos separate from pebbles, and keep earned rewards bound to their owner. Show balances privately. This gives a maker something tangible for five thank-yous without turning a visit into a public popularity contest.

## The station in every home

Make the stand a built-in, waist-high fixture in the main room of each flat or house. Give each main home shape an anchor clear of doors, stairs and walking routes. Model the back and sides, check all four camera rotations, and give the room panel a keyboard-accessible **Work stand** action. Check anchors against starter layouts and route displaced saved furniture through the existing layout recovery before reserving a tile.

An empty stand invites its owner to add work and tells visitors the resident hasn't shared anything yet. Start with two optional cards, one Twitter/X profile and one Substack publication. Store cards, earned rewards and gifts against the player ID so the stand in their next home picks them up automatically.

## Where a card can lead

- For Twitter/X, accept a handle or a plain profile URL on `twitter.com` or `x.com`. For Substack, start with publication homepages of the form `https://<publication>.substack.com/`. Show the resulting destination to the owner before publishing.
- Have the server extract a valid handle or publication slug and construct the HTTPS destination from that identifier. Reject reserved platform routes, extra path segments, credentials, custom ports, queries and fragments. Custom domains, short links and individual posts can be considered later.
- Render a local card with a short plain-text caption, a provider label and the visible destination. External pages open only on an explicit action, with opener and referrer protection. No embed, remote preview fetch, social login or click tracking is needed.
- A supported host limits where the first click goes. The owner can still misrepresent someone else's work, and hosted content can change. Offer **Report this card** beside the link. Extend the existing report flow to capture the published revision, owner, caption and destination on the server. Give moderators a way to unpublish the card and suspend posting for repeat abuse. Describe links as shared by the resident until account ownership is verified.

## Build order and acceptance

1. **Rules and storage.** Add shared week and reward rules. In the SQLite store, persist work cards with stable IDs and revisions, a gift ledger recording giver, maker, week, card and request ID, and purchased unlocks. Derive the weekly remainder from gifts sent and the earned balance from gifts received less purchases. An empty ledger gives existing users the current allowance on first use. Missed weeks need no backfill or scheduled job.
2. **Server actions.** Add typed station read, card edit/remove, give and redeem operations in `shared/protocol.ts` and handlers in `server/game.ts`. Resolve the maker from the current home. Recheck visit access and blocks in both directions, including when the owner is offline. Require owner access for edits and purchases. At gift time, check the published revision so a stale panel can't reward a replacement card unseen.
3. **Atomic gifts and purchases.** Check limits and insert the gift in one write transaction using server time. Enforce uniqueness for giver/maker/week and giver/request ID. On retry, return the recorded outcome for the same request. Commit a purchase only if the balance covers it and the unlock is new. Send the updated totals after commit. Rate-limit writes and review repeated gifting among clusters of new accounts before expanding the reward catalogue.
4. **Home and panel.** Wire the fixture and room action to the same panel. Include the gift remainder, reset time, earned balance and reward price where each matters. Handle an exhausted allowance, a removed card, a lost connection and a returning visitor who already gave this week. Add card reporting and moderator removal before opening the pilot.
5. **Verify and playtest.** Test old saves, moving house, all home shapes and rotations, and giving to an offline owner. Exercise Sunday-to-Monday rollover with a panel left open, self-gifts, two cards for one maker, two concurrent gifts with one remaining, a retry after a lost response, blocked visits, removed cards and duplicate redemption. Cover valid provider inputs and lookalike hosts. Run `npm test`. Ask playtesters to show what they can give and what they can spend, then review how many distinct makers received gifts and how long a first reward took before settling the numbers.
