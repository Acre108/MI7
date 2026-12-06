# Plan: quiz quality and rewards

**Status:** audited on 28 November 2026. The same day, the quality pass rewrote Four Letters, Nine Points, Season, Element and Houseplant, tidied Which Set, Big Five, Work Compass, Four Styles and Four Humours, and replaced four trivia quizzes' questions. Personality answers now show in a random order. The new quality ratings below are the author's own and still need a playtest. All personality results have their planned keepsakes. A 17th quiz, Whose Rules?, went in on 29 November without being listed here; it was added and rated on 30 November, and needs tidying (step 10).
**Scope:** all 17 personality quizzes (`shared/personas/`), the 5 trivia quizzes (`server/data/trivia/`) and the two quiz combinations (`shared/quizCombinations.ts`).

Each quiz gets two separate ratings, because a quiz can be well written and pay nothing, or pay well and be dull:

- **Quality**: is it interesting to answer, and does the result feel earned?
- **Rewards**: does every result earn something, and does earning it mean anything?

Section 4 sets the writing style every quiz has to meet. Agents writing or editing a quiz follow it, and `AGENTS.md` points here.

---

## 1. What the ratings mean

| | Quality | Rewards |
| --- | --- | --- |
| 🟢 **Green** | Meets the style guide (section 4). Answers don't give away the result and every option is a fair pick. | Every result earns a keepsake, and earning it takes real play. |
| 🟠 **Amber** | Works, but some questions give away the result, sound babyish, or have one obviously better answer. | Only some results earn a keepsake, so players have a reason to steer their answers. Or the reward is weak or too easy to earn. |
| 🔴 **Red** | Most answers give away the result, or questions are too easy for the audience, or facts are wrong. | Pebbles only. No keepsake for any result. |

Every personality quiz pays `PERSONA_FIRST_REWARD` pebbles the first time it's taken. The ratings above are about keepsakes, so pebbles alone count as Red.

---

## 2. Personality quizzes

**Feeds:** which combination the quiz votes in (section 3). **K/B** = Kiki & Bouba, **W/S** = Wordcel vs Shape Rotator.

| Quiz | Feeds | Quality | Why | Rewards | Why |
| --- | --- | --- | --- | --- | --- |
| **Four Letters** | W/S (S/N letter) | 🟢 | **Rewritten.** E/I now asks where attention goes (thinking out loud, the train journey), not party energy. Every pair is a fair pick. *Was 🔴: a party-only E/I, flattering answers, stock scenarios.* | 🟢 | All 16 results: one furniture piece and three garments each. |
| **Nine Points** | — | 🟢 | **Rewritten.** 9 questions with five motives each. Most give one action and ask why ("You stay late. Honestly, why?"). Each type appears 5 times (was 4). *Was 🔴: answers named the types, heavy "fear" question, frequent ties.* | 🟢 | All 9 results earn a distinctive floor lamp. |
| **Which Season?** | K/B | 🟢 | **Rewritten.** 7 questions scored on temperament: spring starts things, summer gathers people, autumn looks back, winter goes still. No seasonal imagery in any answer. *Was 🔴: every answer was a picture of its season.* | 🟢 | All 4 results earn a garment and an umbrella. |
| **Your Element** | K/B | 🟢 | **Rewritten.** Earth is steady, water reads people, air chases ideas, fire goes all in. No element imagery. *Was 🔴: river, campfire, "Sea blues".* | 🟢 | All 4 results earn a finish. |
| **Which Houseplant?** | K/B | 🟢 | **Rewritten.** Situations (being ill, first week at a job, texting style) and fairer answers. *Was 🟠: "Leave me be", "Notice me!".* | 🟢 | All 4 results earn a furniture piece. |
| **Which Set Are You?** | — | 🟢 | **Tidied.** The two questions that asked for the result outright are replaced (what you notice in a flat, the bedside table). Theme imagery elsewhere is fair for this quiz. | 🟢 | All 4 results earn a signature furniture piece. |
| **The Big Five** | — | 🟢 | **Tidied.** Now three statements per trait, interleaved, with the message-or-call truism and the desk cliché gone. The result screen says "Your strongest trait is…" (`resultIntro`), with all five bars below it. | 🟢 | All 5 results earn a finish. |
| **Work Compass** | W/S | 🟢 | **Tidied.** Evening classes and grown-up jobs replace school subjects and "Mayor". | 🟢 | All 6 results earn a finish. Two also work on clothes. |
| **Four Styles** | W/S | 🟢 | **Tidied.** The meeting and frustration questions now describe behaviour, and the "Just do it" slogan is gone. "People come to you for…" is now helping a friend move flat. | 🟢 | All 4 results earn a finish. |
| **Four Humours** | — | 🟢 | **Tidied.** Situations replace self-descriptions: the notes app, the restaurant, a wedding, a cancelled train, planning a group trip. | 🟢 | All 4 results earn a garment. |
| **Conflict Style** | — | 🟢 | Real situations, five fair answers, good jokes ("Buy more plates"). | 🟢 | All 5 results earn a finish. |
| **What Kind of Guest?** | — | 🟢 | Playful and specific. The light tone suits it. | 🟢 | All 5 results earn a furniture piece. |
| **Lark or Owl** | — | 🟢 | It can't hide what it measures, and doesn't need to: the answer really is the question. | 🟢 | All 3 results earn a garment. |
| **Social Battery** | — | 🟢 | Same as Lark or Owl. "Find the cat" sets the tone. | 🟢 | All 3 results earn a garment. |
| **Market Day** | — | 🟢 | Indirect and charming: the results come from what catches your eye. | 🟢 | All 3 results earn a finish. |
| **Whose Rules?** (`kegan`) | — | 🟠 | Inspired by Kegan's stages of adult development. Specific adult situations, often "same action, different reason" (turning down a promotion), and balanced: all four results in all eight questions. But it fails the fair-pick test. The results are numbered Stage 2 to Stage 5, so they read as a ladder; the Bridge's answers sound like the wise ones ("Secretly delighted. There's always more of me I can't see"); and some Dealmaker answers are embarrassing to pick ("Follow it whenever someone's checking"). The cover test is borderline: each result keeps one recognisable voice. See step 10. | 🟢 | All 4 results earn a finish. |
| **Star Sign** | — | — | No questions: it reads your birthday. | 🟢 | All 12 results earn one furniture piece and three garments each. |

### Trivia quizzes

Trivia prizes are awarded only for a perfect run, so the rewards rating depends on how hard the questions are.

| Quiz | Quality | Why | Rewards | Why |
| --- | --- | --- | --- | --- |
| **Pub Quiz** | 🟢 | **Rewritten** at pub-quiz level (Mercury is the closest planet, the octothorpe, Cleopatra and the Moon landing). *Was 🔴: hexagon sides, the Red Planet.* | 🟢 | Pot-bellied Stove for a perfect run, which now takes real knowledge. |
| **Field Notes** | 🟢 | **Rewritten.** The sunflower error is fixed: grown heads face east. *Was 🔴: baby frog, spider legs, a factual error.* | 🟢 | Watering Can for a perfect run. |
| **Sound Check** | 🟢 | **Rewritten.** Concert pitch, luthiers, solfège and tempo markings. The "largest violin" question was dropped, because the double bass's family is disputed. *Was 🔴.* | 🟢 | Record Player for a perfect run. |
| **Design Eye** | 🟢 | **Rewritten.** The wallpaper question now asks about the "straight match" (was "repeat", which was wrong). Adds Helvetica, the Bauhaus and chevron vs herringbone. *Was 🔴.* | 🟢 | Terrazzo finish for a perfect run. |
| **Baker's Dozen** | 🟢 | **Rewritten.** Eight questions from a bank of thirteen cover pastry techniques, regional bakes and bread science. | 🟢 | Hearth Bread Cart and Gingham Brolly for a perfect run. |

---

## 3. Quiz combinations

A combination takes one vote from each of three quizzes and needs all three results on the card. A quiz can split its vote (half to each side); a combination that allows that names a tie-break quiz. Rewriting any of these quizzes changes who lands where, so **check this table whenever you change what an outcome means**, not only its questions. Outcome IDs never change (old saves depend on them).

### Kiki & Bouba

| Quiz | Votes Kiki | Votes Bouba |
| --- | --- | --- |
| Your Element | air, fire | earth, water |
| Which Season? | spring, winter | summer, autumn |
| Which Houseplant? | cactus, monstera | fern, ivy |

**Rewards 🟢:** Kiki avatars are faceted and low-poly. Bouba avatars are smooth and high-poly. Everyone sees the player's silhouette in any render style. Private player cards hide the quiz results used to choose it. The player's own room view still gets the matching shape effect when using the corresponding render style.

**Quality 🟢:** all three quizzes were rewritten without changing what any outcome means. Kiki still gets the crisp results (spring starts things, winter goes still) and Bouba the warm ones (summer, autumn).

### Wordcel vs Shape Rotator

| Quiz | Votes Wordcel | Votes Shape Rotator |
| --- | --- | --- |
| Four Letters | N and F (half a vote each) | S and T (half a vote each) |
| Work Compass | Artistic, Social, Enterprising | Realistic, Investigative, Conventional |
| Four Styles | Inspiring, Steady | Direct, Careful |

An NF casts a whole vote for Wordcel and an ST a whole vote for Shape Rotator. An NT or SF splits, and if the other two disagree, Work Compass decides (`tieBreak`).

**Reward:** the Neverending Draft (Wordcel) or the Orbiting Solid (Shape Rotator). **Rewards 🟢.**

**Decided (5 December 2026): S/N and T/F both count.** Wordcel vs Shape Rotator is roughly words against spatial and numerical thinking. S/N alone measured concrete detail against underlying meaning, which only half fits, so Four Letters now splits its vote between S/N and T/F. Work Compass breaks ties, as the most direct measure of people and words against things and systems.

---

## 4. Style guide for quizzes

**Agents: every new or edited quiz must meet this section.** Check it with the review steps in 4d before calling a quiz done.

### 4a. Who we're writing for

A smart 30-year-old. They've done a hundred online personality tests and can tell when a question is fishing for an answer. Write for them warmly and plainly: clever, never pretentious, never babyish. British spelling. Short sentences.

### 4b. Personality quizzes

1. **Ask how people behave, never which picture they like.** The result comes from what the player does. An answer must not contain the result's own imagery: no snow in the Winter answer, no river in the Water answer. The outcome blurbs say which trait each result stands for, so score that trait.
2. **Every answer is a fair pick.** A sensible, decent person could choose any option without feeling worse about themselves. No option should be obviously kinder, cleverer or more fun. If one sounds like the right answer, rewrite the others until they're just as appealing.
3. **Use specific situations.** "A friend's business plan has a flaw they haven't spotted" beats "Making a tough choice, you lean on…". Avoid abstract self-ratings like "Your energy right now…".
4. **Same action, different reason.** This works especially well for motivation quizzes like Nine Points: describe one behaviour and ask *why* the player does it. For example: "You stay late to finish something. Honestly, why?"
5. **No clichés.** Skip the scenarios every online test uses: the party, packing for a trip, following a recipe, your desk.
6. **No truisms, no heavy fears, no school.** Don't use statements nearly everyone agrees with ("I'd rather message than call"). Don't ask players to admit to something painful ("Deep down, you fear being useless"). Frame things for adults, not school subjects.
7. **Keep quizzes distinct.** Don't measure what another quiz already measures. Four Letters' E/I shouldn't repeat Social Battery.
8. **Humour is welcome, but keep it light.** One or two good jokes per quiz ("Buy more plates", "Find the cat") is plenty. Don't make every answer a joke.
9. **Balanced scoring.**
   - Every outcome appears in the same number of questions.
   - Axes use an odd number of questions.
   - Aim for at least five appearances per outcome in a `top` quiz, so ties are rare.
   - A tie goes to the most recent pick, so don't finish on a question that just asks for the result.
10. **Results are permanent.** Outcome IDs and their meanings are saved and drive combinations (section 3). You can improve names and blurbs. Changing what an outcome *means* needs the combination table checked.
11. **No trademarked tests.** Follow the public idea, not the branded test: no "Myers-Briggs", "MBTI", "DiSC" or their questions (see `shared/personas/definition.ts`).

### 4c. Trivia quizzes

1. **Pub-quiz difficulty.** A smart adult should get about 5 or 6 of 8, and a perfect score should take some luck or real knowledge. A prize keepsake is earned only on a perfect run, so easy questions make the prize mean nothing.
2. **Choose questions with a good answer.** Pick questions where the player thinks "I think I know this" and the answer is worth hearing. For example: Mercury, not Venus, is on average the closest planet to Earth.
3. **Make every wrong answer believable.** They should be the same kind of thing as the right answer. No joke answers ("Wax only"), and no answer from the wrong category (granite is a rock, not a substance).
4. **Check every fact.** Avoid popular half-truths (grown sunflowers don't follow the sun), anything that changes over time (records, current holders) and trick wording.

### 4d. Review steps

Run all of these before handing over a quiz:

- **Cover test:** hide the outcome keys. If you can match each answer to its result in a couple of seconds, the question leaks: rewrite it.
- **Fair-pick test:** for each question, ask "would anyone be embarrassed to pick this?" If yes, rewrite it.
- **Balance check:** count how often each outcome appears. Every outcome should appear equally often.
- **Combination check:** if the quiz feeds a combination, confirm the vote table in section 3 still makes sense.
- **List it:** give a new quiz its row and ratings in section 2, and its keepsakes in [plan-quiz-rewards.md](plan-quiz-rewards.md). Update the counts at the top of both plans.
- Run `npm test`.

---

## 5. Build order

Each step lists the quality work first, then the reward work.

1. ~~**Fix trivia facts.**~~ Done in the trivia rewrite.
2. ~~**Rewrite Season and Element.**~~ Done. Outcome IDs kept.
3. ~~**Rewrite Four Letters.**~~ Done. The Wordcel question in section 3 is still open.
4. ~~**Rewrite Nine Points.**~~ Done. The nine floor lamps are implemented.
5. ~~**Raise trivia difficulty.**~~ Done for all five trivia quizzes, including Baker's Dozen.
6. **Finish partial rewards.**
   - Done for Four Humours and Conflict Style. Every result earns a reward.
   - Done for Kiki & Bouba. The avatar's silhouette follows the result in every render style.
7. **Playtest the rewrites.**
   - Take each rewritten quiz with the outcome names hidden (the cover test, 4d).
   - Check that results spread across the outcomes rather than piling onto one.
8. ~~**Finish the remaining 🟠 quality items.**~~ Done: Big Five, Four Styles and Four Humours are now 🟢.
9. **Personality keepsakes:** implemented. See [plan-quiz-rewards.md](plan-quiz-rewards.md) for the catalogue and pending visual review.
10. **Tidy Whose Rules?** Keep the outcome IDs; it feeds no combination, so names and blurbs can change freely.
    - Drop the stage numbers from the result names, or say plainly that no stage is better. A developmental ladder makes the top rung the right answer.
    - Rewrite the Dealmaker answers so a decent person would happily own them: practical and fair, not rule-dodging ("whenever someone's checking", "the one who signs off my appraisal").
    - Make the Bridge's answers as plain as the others, so curiosity isn't the flattering choice.
    - Then run the 4d review and move it to 🟢.

**Also built:** personality answers now show in a random order (`client/src/games/persona.ts`), so an outcome never sits in the same place. Before this, Four Letters always put E, S, T and J first. Scale questions set `ordered: true` to keep their order, as `agree()` does.

### Tests

- **Balanced outcomes (added):** `every personality outcome is offered equally often` in `tests/rules.test.ts`. It was checked by unbalancing Which Set Are You?, which made it fail.
- **Reward coverage (added):** every saved personality result earns its complete set of rewards exactly once.
