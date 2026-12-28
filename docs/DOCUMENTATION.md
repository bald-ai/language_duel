Disclaimer: This is an indie app currently with no users.

# Language Duel Documentation

## Ordinary verification

Run `npm run verify` (or `npm run verify -- all`) for ESLint, app TypeScript,
Convex TypeScript, the full one-shot Vitest suite, and Python verification-tooling
regressions. Select one or more checks, for example `npm run verify -- lint convex`;
only the named checks run, in the supplied order. Use
`npm run verify -- --help` for usage. The runner stops at the first failure and
returns a nonzero exit status; later checks are not run. It runs from the project
root regardless of the invoking directory and prints results to the terminal.
TypeScript checks disable incremental output. Convex is checked separately because
its ES2021 library configuration is stricter than the app's. No coverage, metrics,
mutations, deployment, or paid-service checks are included. For individual test
files, use the existing `npm run test:run -- <test files>` command.

The completed Convex compatibility cleanup, deployment targets, authorized data
reset, and live verification are recorded in
[`convex-reset-verification.md`](convex-reset-verification.md). Data stored before
learning languages existed needs the conversion in
[`language-versions-data-conversion.md`](language-versions-data-conversion.md)
before this schema can be deployed over it.

## Personal notes and future ideas

Personal notes and future ideas belong in `Dev/` at the project root, as individual
`.md` files. Preserve that folder and its contents during cleanup. Do not delete,
move, rename, or consolidate those notes into `DOCUMENTATION.md` or other
operational documentation unless the user explicitly asks to change those notes.
An idea saved there is for later work; saving it does not authorize implementation.

## What This App Is

Language Duel is a collaborative language-learning app built around shared practice, structured play, and reusable study content. Users create and study themes, run solo practice, play duels with another person, set weekly goals together, receive notifications and reminders, and use TTS audio to hear answers.

The product name makes it sound more competitive than it currently feels in practice. The app has competitive mechanics, but the broader experience is closer to learning together with game-like structure than to trying to beat another person at all costs.

## Current Product Thesis

"Duel" is legacy naming and no longer fully describes the app. The current best interpretation is collaborative language practice with playful structure, pacing, and shared motivation.

Side-by-side real-life use is an important mental model for this product. A good way to think about it is that the mechanics create rhythm for two people learning together, even when the UI still uses more competitive language.

Each player learns their own language (Spanish, French or German) and two players never need the same one. The language follows the player, the game stays shared: same prompts, same rounds, same rules, own answers. An Own Words Duel goes one step further and lets each player bring their own words too. This exists so that two friends can spend time together, not to make the app a deeper language course.

The direction is still evolving. AI should treat this thesis as the current best description, not as a finished product definition.

## Core User Experiences

- Manage themes: A user creates, edits, generates, shares, archives, and sometimes collaborates on themes. Themes are the core content unit that feeds study, solo practice, duels, and weekly goals.
- Generate themes: Sentence batch generation always enters Pick & Prune; the unused direct append controller action has been removed. AI-generated theme content uses Pick & Prune first, so users review generated words or sentence rounds and keep only the useful entries before the content becomes a draft or is appended to an existing theme.
- Solo practice: A user practices against the app without needing another player. The ad-hoc Learn + Practice flow, weekly-goal solo practice, boss solo practice, and spaced repetition all support word themes, sentence themes, or mixed selections. Sentence practice uses a fill-the-blanks ladder where higher levels blank more of the sentence until the user builds the whole sentence.
- Start or join a duel: Two users accept a challenge and practice together. In practice this can be synchronous in-app play or a structure that supports learning together in real life.
- Duel modes: New challenges choose `PvP`, `PvE`, `Relay`, or `Tag Team`. PvP is the competitive mode with sabotages and request-hint mechanics. PvE is the cooperative mode with a shared hint pool. Relay is the turn-based hand-off mode where one player picks the next round from the remaining content and the other player answers it, then roles swap. Tag Team is the shared sentence-board mode where players alternate placing the next tile together.
- Own Words Duel: A separate button on the home screen starts a PvP duel in which each player practices their own themes in their own language. The challenger picks a friend, their own language and themes, and a level. The friend picks their own language and themes when accepting. Neither chooses for the other.
- Weekly goals: A user can create a solo goal, or two users can create a shared goal. Goals collect themes, lock in a snapshot, and track completion toward boss-style milestone moments.

## System Map

- `app/` contains the Next.js user-facing routes, pages, and feature UI.
- `convex/` contains the backend logic, schema, queries, mutations, actions, cron jobs, and feature rules.
- Clerk handles authentication and user identity.
- Notifications, scheduled reminders/emails, and TTS support are cross-cutting systems used by several features rather than isolated add-ons.

## Data Model Overview

- `users`: user identity, profile, learning language, credits, TTS preferences, theme presentation preferences, archived themes, and presence-related state.
- `themes`: user-created word or sentence collections with metadata, sharing state and edit permissions. An item is one English concept with a `versions` entry per learning language.
- `friendRequests`: pending or resolved requests that let users connect before collaborating directly.
- `friends`: accepted user-to-user relationships used across duels, goals, and shared content flows.
- `challenges`: pending person-to-person duel invites, including participants, both players' languages, chosen themes, and optional weekly-goal linkage. An own-words challenge (`ownWords`) holds the challenger's themes in `themeIds` and, once accepted, the friend's in `opponentThemeIds`.
- `duels`: accepted two-person gameplay sessions, including participants, frozen `languages`, chosen themes, one generated deck per language in play (`decks`), or one per player in an Own Words Duel (`playerDecks`), game state, and optional weekly-goal linkage.
- `soloPracticeSessions`: single-player practice sessions in one language, including chosen themes, generated session content, and optional weekly-goal linkage.
- `weeklyGoals`: solo or shared goals that track chosen themes, each participant's language, participant lock state, lifecycle state, completion progress, and boss readiness.
- `notifications`: in-app event records for friend requests, challenges, duel activity, and weekly-goal events.
- `notificationPreferences`: per-user settings controlling which notification and reminder events should fire.
- `emailNotificationLog`: idempotency and audit support for sent email notifications and reminders.

Important relationships:

- Users own themes and can also see or edit some themes through sharing rules.
- Users connect through friend requests and `friends`, then collaborate through challenges, duels, and weekly goals.
- Challenges reference users and themes, and accepted challenges create duels. Some challenges and duels are created in the context of a weekly goal.
- Notifications and reminder systems reflect activity from friend, challenge, duel, and weekly-goal flows instead of being standalone features.

Learning languages:

- Supported languages and their grammar facts live in `lib/languages.ts`. Prompts are always English. A new language needs an entry there, in `perLanguage` in `convex/schema.ts`, a word-type grammar in `lib/themes/wordTypeGrammar/`, sentence rules in `lib/generate/prompts.ts` and infinitive endings in `lib/generate/semanticValidation.ts`; the compiler names most of the places.
- A theme is playable in a language only when every item has that version (`isThemeReadyForLanguage`). A missing version is shown in the pickers and blocks launching, accepting and locking a goal. When no theme is ready, the picker says so and leads to Manage Themes. Someone who cannot edit a friend's theme can duplicate it and add the language to their copy. Duels never silently shrink to the items both languages share.
- Most code reads one language as flat rows (`projectThemeWords`, `projectSentenceRounds`) and writes them back through the merges in `lib/themes/languageVersions.ts`. A merge touches one language only, so two people can edit different languages of one theme at the same time. Changing the English of an item asks whether the other languages keep their versions. Deleting an item removes it in every language, so the editor names the deleted items (`removedPrompts`): an item that is only missing from the saved rows stays, and rows of an item that a partner renamed or deleted meanwhile are ignored. The editor then says which edits were left out (`getLostEdits`).
- "Add a language" drafts the missing versions with AI, in batches, using an existing translation to settle the meaning. Drafts land in the editor as unsaved rows, so they are reviewed there before saving.
- `duels.languages` is frozen when the invite is accepted. The invited player may switch their own language on a normal invite, among the languages its themes are ready in when they accept. If the challenger's language is the one missing by then, no choice is offered and the invite says so. Weekly-goal duels keep the goal's languages.
- `duels.decks` holds one deck per language in play. Decks are parallel: one `itemOrder`, and position N is the same English item, difficulty and point value in each. Players learning the same language share a deck. Own Words Duels are the exception, see below.
- `convex/helpers/viewerSafeDuel.ts` builds what a client receives, from an explicit list of fields. A player gets their own deck, never the partner's, until the round is over. After that `partnerAnswers` shows how the partner says it, which is the point of playing across languages. `tests/convex/crossLanguageDuels.test.ts` checks every mode for leaked answers.
- Hint budgets, timers and lives are shared by the pair. What a hint does (`currentQuestionHintEffects`) is per language, because options and tiles are. A PvP hint giver sees the requester's options.
- Goals store a language per participant, taken from their profile, changeable until they lock. Locking checks both languages. Bosses, practice and spaced repetition use those languages from then on.
- French nouns whose article is elided carry their gender as a marker, `l'eau (f)`. It is removed from options and shown only on the reveal, because it would point at the right option. `(Irr)` on verbs is removed too and never shown. English prompts have no markers: "friend (m)" and "friend (f)" are two words, so compare prompts with `normalizeEnglishPrompt` and answers with `normalizeForComparison`.
- Typing accepts missing accents, `ss` for `ß`, `ae`/`oe`/`ue` for umlauts, `oe` for `œ`, and either apostrophe.
- Tile casing is settled when the tile pool is built (`caseSentenceTile`): everything is lowercase, except that German nouns keep the capital that belongs to them.

Theme generation lifecycle:

- Word batch generation always uses Pick & Prune; unused direct-generation modes and their count controls have been removed. For a new word theme it requests `20` generated words, shows them in a review screen, lets the user remove and restore entries, and only creates the unsaved theme draft from the kept words.
- Adding generated words to an existing theme also opens Pick & Prune first. It over-generates `10` words, opens the same review screen, and appends only the kept words to the current local theme words.
- Removed Pick & Prune words are not deleted from a saved theme because the review happens before the new generated words are saved. The removed list is just a temporary review bucket.
- Continuing Pick & Prune requires at least one kept word. Discarding a new-theme Pick & Prune review drops the generated list and returns to the theme list; discarding an existing-theme review returns to the theme detail without appending anything.
- Sentence themes use the same review-first flow. Generating a sentence theme over-generates rounds (2× the requested count) and opens a sentence Pick & Prune review (each row shows the English prompt and its answer with remove/restore) before the kept rounds open in the sentence editor. Adding generated sentence rounds to an existing theme opens that same review screen before appending kept rounds.
- Generated content is validated through the shared theme-generation API and semantic validation rules before it reaches the review or draft flow. Word-field editing also requires a complete response for the requested field: a word includes its answer and wrong answers, an answer includes its text, and a wrong answer includes its text. Incomplete responses show a generation error and preserve the current edit for retry.

Duel mode lifecycle:

- `duelMode` is required on challenge creation and is copied from the pending `challenges` record into the accepted `duels` record.
- The mode is shown on challenge notifications so the accepting player can see whether the invite is `PvP`, `PvE`, `Relay`, or `Tag Team`.
- The mode picker appears on normal challenge creation, weekly-goal boss duel creation, and spaced-repetition duel creation.
- `PvP` keeps the competitive tools: sabotages, request-hint, accept-hint, and option elimination. Those actions are allowed only in `PvP`.
- `PvE` removes sabotages and request-help UI. Instead, both players see the same hint pool during the answering phase.
- The PvE WORD hint pool has four one-use hint types: `50/50`, `+15 Seconds`, `Anagram`, and `Letter Count`.
- A PvE hint is shared team state: either player can fire it, it affects both players, there is no consent step, and only one hint can be fired per question.
- Every PvE hint gives a universal timer bump; `+15 Seconds` is the bigger timer hint because it includes the universal bump plus its own extra time.
- PvE is designed around two players sitting together and talking in real life. Do not add request pings, consent prompts, or extra notification noise unless that product assumption changes.
- Sentence rounds now share ONE structure across every mode (PvP / PvE / self-duel): build-and-confirm, built strictly in order — tap tiles into slots, peel the last, verify the whole sentence on Confirm. There is no per-tap validation (the old per-tap PvE board is retired); a wrong tile can occupy a slot and the whole sentence is graded on Confirm. Scoring is the build-and-confirm ladder for every mode (0 failed Confirms → +1, 1 → 0, ≥2 → −1, with a −1 floor); a boss/SR sentence round loses one life per unsolved round (on Confirm), not per wrong tap. Every sentence mode uses one timer, `SENTENCE_TIMER_SECONDS = 60`. Only the footer tools differ by mode, exactly like word rounds.
- Sentence rounds get their OWN PvE hint pool (separate budget from the word pool, `sentenceHintPoolUsed`): three one-use hints — `Freeze (+30s)`, `Remove distractors` (greys out every decoy tile), and `Reveal 2 tiles` (marks up to 2 correct slots, never the whole sentence). Same shared-team semantics as the word pool (either player fires, hits both boards, no consent, one hint per question). Every sentence hint also grants a universal +10s; Freeze is the dedicated time hint at 30s total. The reveal mark is a top-right amber slot badge that turns green ✓ once the tile is placed in its slot, with a gentle pulse on the next-due tile; marks persist through Reset. The accumulated hint time rides on `currentQuestionTimerBonusSeconds` (the single timer source — the mutation never pushes `questionStartTime`).
- PvP sentence rounds get sabotages (the symmetric counterpart to the PvE hint pool), reusing all four existing effects (`sticky`, `bounce`, `trampoline`, `reverse`) on the build board — PvP-only, shared 5-per-duel budget, one-per-question. Only the UNPLACED pool tiles fly (bounce/trampoline) or scramble (reverse); placed tiles and the Confirm/Reset row stay anchored so the player can keep building. Sticky is a drop-in full-screen overlay. The first Confirm clears any active sabotage, so the retry is always a clean board.
- The challenge difficulty preset (Easy/Medium/Hard) shapes both content types. For word positions it drives the progressive difficulty mix; for sentence rounds it decides how many of the 3 stored distractors actually appear on the board (Easy → 1, Medium → 2, Hard → 3). No sentence content is regenerated — every sentence still stores 3 decoys; we just show a subset at play time. The single source of the 1/2/3 mapping is `SENTENCE_DISTRACTOR_COUNT_BY_LEVEL`; the count is selected once in `buildDuelQuestionSet` (`lib/answerShuffle.ts`) and passed into the one tile-board builder, `buildSentenceQuestionSnapshot` (`lib/sentenceGameplay/engine.ts`). Because the preset now affects sentences, the difficulty picker shows for sentence-only duels too. Boss duels have no picker and fall back to the default Easy → 1 distractor. Scoring stays flat regardless of difficulty (clean = 2, messy = 1, timeout = 0). Spaced Repetition uses the same mixed word + sentence session-item path.
- Sentence tiles render with their leading capital and trailing sentence punctuation stripped so the first and last tiles do not reveal their position. Matching still uses the raw token, and the post-round reveal shows the canonical sentence with the English prompt stacked above it in the same type so the two languages line up.
- `Relay` is a turn-based hand-off mode with no sabotages, no shared hint pool, and no per-turn difficulty preset. The picker hands a single round to the rival, the rival answers it, then the rival becomes the next picker. See the Relay duel lifecycle below for details.
- `Tag Team` is a sentence-only cooperative mode. Players alternate turns placing the next tile and score a shared point only when the sentence is completed before the shared timer expires. Players learning the same language share one board. Players learning different languages each build the sentence on their own board and see the partner's grow; the point needs both boards, whoever finishes first leaves the remaining turns to the other, and the shared clock is `TBT_MIXED_QUESTION_TIMEOUT_SECONDS`. The interface prototype in `Dev/` left mixed-language Tag Team out, so treat the two boards as an open design choice.

Relay duel lifecycle:

- Relay supports mixed word + sentence decks. Each position renders its own answer surface based on its kind: words use the six-option MC grid, sentences use the build-and-confirm tile board (the picker watches the answerer's board fill live). With two languages the round is served in the answerer's language, and the feedback shows the item in the picker's too.
- Relay has three phases tracked on the duel record: `pick`, `answer`, and `feedback`. Only `answer` is timed.
- The challenger always picks first. After every answered round (correct, wrong, or timed out) the answerer becomes the next picker, so turns alternate by outcome of play rather than by a fixed schedule.
- The pick phase shows the picker the remaining positions (resolved and currently assigned positions are excluded) plus a per-player hard-upgrade budget. The non-picker sees a waiting screen.
- Each player gets `ceil(poolSize / 10)` hard-upgrade tokens at duel creation (`RELAY_HARD_BUDGET_DIVISOR = 10`). Using a token swaps the served question for the pre-built "hard" variant of that word position. Tokens are independent per player and do not refund on wrong answers or timeouts.
- Relay word questions are six-option, uniform-medium-difficulty by default; the difficulty preset selector is hidden on Relay and the backend ignores any preset that gets sent. The hard upgrade is the only per-turn difficulty lever, and it is disabled on sentence positions (the 🔥 toggle is hidden on sentence rows and `relayPick` rejects it). Sentences always serve a fixed easy (1-distractor) pool, so the served board equals the board the validator reads.
- The answer phase countdown is per-position: word positions use `RELAY_ANSWER_TIMEOUT_SECONDS = 21`, sentence positions use `SENTENCE_RELAY_TIMER_SECONDS = 60` (`relayAnswerWindowMs` is the single source, mirrored client-side; the client countdown anchors on `relayAnswerStartedAt`). A Convex scheduled function is the source of truth for timeouts; the client timer is just display.
- Timeout counts the position as wrong (no score) and resolves + hands off in a single step — Relay never parks in `feedback` after a timeout, because the answerer is likely gone.
- Scoring is a flat `RELAY_QUESTION_POINTS = 1` per resolved position credited to the answerer. A sentence scores the point for building the sentence correctly within the timer, no matter how many Confirms it took; a wrong Confirm stays in the answer phase to retry. Like PvP, a Confirm returns a per-tile correctness mask that colors each placed tile green/red. Sentences route through `relaySentenceTap` / `relaySentenceRemoveLast` / `relaySentenceReset` / `relaySentenceConfirm`, not the word-only `relayAnswer` path. There is no per-position point variation and no streak bonus.
- The duel completes when every position in `itemOrder` has been resolved and no position is currently assigned (`isRelayFinished`). The final-results panel then replaces the picker/answer UI.
- Server enforcement lives in `convex/relayDuel.ts` (`relayPick`, `relayAnswer`, `relayAdvance`, `relayTimeout`) and the pure rules in `lib/duel/relayEngine.ts`. UI lives in `app/duel/[duelId]/components/RelayDuelView.tsx`.

Own Words Duel lifecycle:

- An Own Words Duel is a normal PvP duel with a different start: `duelMode` is `pvp` and timers, points, sabotages, pausing and results run through the same code. `playerDecks` on the duel is what makes it one (`isOwnWordsDuel`). Read a player's deck through `getPlayerDeck` in `lib/duel/decks.ts`, never through `decks`, which is empty here.
- It has its own creation and accept flow (`convex/ownWordsChallenges.ts`, `hooks/useOwnWordsLobby.ts`, `OwnWordsDuelModal`, `OwnWordsInviteModal`). The normal accept mutation refuses these challenges, because accepting needs the friend's language and themes. Declining, cancelling and expiry are shared with normal challenges. Weekly goals, bosses, spaced repetition and the other modes don't use it.
- Position N is a different item for each player but always the same kind, difficulty and points. The player with fewer words sets the number of word rounds, and the same goes for sentences; the other player gets a random selection. Words never play against sentences, because their timers and points differ, so the two sides need at least one kind in common. `lib/duel/ownWords.ts` holds these rules and the text that explains them while the friend picks.
- An English prompt that both players brought is played by both in the same round. Two players learning the same language would otherwise see the answer to a word of their own that is still to come. If one player's themes contain that prompt twice, the shared round comes first.
- Each theme only has to be ready in the language of the player who brings it. A player can listen to and open only their own side's themes through the duel (`convex/helpers/themeAccess.ts`).
- `playedRounds` records what both players answered when a round ends. The client gets it as `ownWordsRounds`, for finished rounds only, and shows it on the reveal and in the results. While a round is running a client gets nothing about the partner's item. `tests/convex/ownWordsDuels.test.ts` checks every step for leaks.
- Begging for help works without showing the helper anything: when they accept, the server removes two wrong options for the player who asked. The helper gets the usual bonus.

Weekly goal lifecycle:

- Stored lifecycle values are `draft`, `locked`, `grace_period`, and `completed`.
- `lock_proposed` is derived, not stored: the goal is still `draft`, at least one participant lock flag is true, and not all required participants have locked.
- Theme progress can be marked during planning, including `draft` and derived `lock_proposed`; boss access still starts only after both participants lock.
- Weekly-goal solo practice uses live original themes before full lock. After full lock, it uses the weekly-goal snapshots, so later edits to original themes do not affect snapshot practice.
- Mini boss and big boss status values are `unavailable`, `ready`, and `defeated`.
- Completed goals are retained in the database but hidden from the active weekly-goal list.
- Completed weekly goals feed Spaced Repetition under `/repetition`. SR progress is personal per user, uses the locked weekly-goal snapshots only, and can be advanced by solo completion or by a successful SR duel when that participant's own repetition step is ready.
- Declined draft goals are deleted.
- Goal lifecycle `completed` and big boss status `defeated` intentionally use different words so the final goal state and final boss outcome are not confused.

## Entry Points For AI Work

- Start in `convex/schema.ts` when you need the core data shape and the main domain entities.
- Start in `app/` when the work is about user-facing routes, screens, or UI behavior.
- Start in `convex/` when the work is about backend rules, persistence, notifications, reminders, or feature flows.
- Start in `hooks/` when the work is about client-side orchestration such as duel lobby behavior or user syncing.
- Start in `lib/` when the work is about shared pure logic, validation, scoring, theme helpers, or other reusable domain utilities.

## Domain Terms

- Theme: the core content unit, made of words and answers plus metadata like description, word type, sharing, and editability.
- Pick & Prune: a generation review flow where the app intentionally creates more candidate words or sentence rounds than needed, then the user removes weak entries before saving or appending the kept content.
- Padded handle: the canonical concrete user label, formatted like `Alex#0123`. Generic status copy can still use product words like "Someone" when no user label is available.
- Learning language: the language a player answers in. It belongs to the player, not to a theme or a duel.
- Version: how one theme item is said in one learning language, with its own wrong answers, tiles and recording.
- Deck: a duel's session items and questions in one language, or for one player in an Own Words Duel.
- Adjective themes use the masculine singular/base form in Spanish and French and the undeclined form in German, without articles or irregular markers.
- Adverb themes use adverbs in canonical form, preferring -mente / -ment when derivable; pure adverbs (bien, siempre, toujours, immer) stay as-is. German uses the undeclined adjective. In Spanish and French, wrong answers may include at most one bare-adjective distractor (for example, "rápido" as a distractor for "rápidamente").
- Duel: a structured two-person practice session. The name sounds more competitive than the broader product intent.
- Challenge: a proposal sent to another person to start a duel.
- Own Words Duel: a PvP duel where each player brings their own language and themes. Called `ownWords` in code and data.
- PvP: competitive duel mode with sabotages and request-hint mechanics.
- PvE: cooperative duel mode with a shared hint pool and no sabotage/request-help mechanics.
- Relay: turn-based duel mode. The picker hands a single position from the remaining content to the rival, the rival answers it, then the rival becomes the next picker. Six-option word questions, uniform medium difficulty, with a per-player hard-upgrade token budget.
- Tag Team: sentence-only cooperative duel mode. Two players alternate turns placing the next tile and build the same sentence together, on one board or on one per language.
- Hard upgrade (Relay): a token the picker can spend when handing over an eligible word position to swap the served question for the pre-built hard variant of that word. Per-player budget is `ceil(poolSize / 10)`.
- Shared hint pool: the PvE team hint budget. It belongs to the duel, not to one player.
- Solo practice: a single-player learning flow without another player.
- Weekly goal: a solo or shared study plan, built from selected themes and tracked toward completion.
- Boss: a milestone challenge generated from weekly-goal progress, used to turn shared progress into a more game-like event.
- TTS: text-to-speech audio generated in the theme editor and attached to a content row — a word's answer, or a sentence theme's canonical sentence, in each language. Word TTS plays in studying and challenge flows; sentence TTS also plays from stored audio in solo study/practice reveal moments and duel sentence reveal/feedback moments.

## App-Specific Gotchas

- Theme access is not just public versus private. Themes can be private or shared, and shared themes can separately allow or forbid friend editing.
- "Duel" does not always mean head-to-head competition. Many flows use duel mechanics as structure for collaborative practice.
- Challenge invites, accepted duels, and solo-practice sessions are separate records with separate state shapes.
- Mode-specific duel actions are enforced at the Convex mutation boundary through `assertDuelMode`; UI hiding is only for clarity.
- PvE mode is not just PvP with sabotages hidden. PvE has different interaction rules, a shared hint pool, and a co-located-player product assumption.
- Relay mode is not a PvP/PvE variant. It has its own phase machine (`pick`/`answer`/`feedback`), its own server mutations in `convex/relayDuel.ts`, and ignores the difficulty preset because difficulty is controlled per-turn via the hard-upgrade token instead.
- Two players' rounds only line up by item in normal duels. In an Own Words Duel position N holds two different items, so don't compare the partner's answer with the viewer's options.
- Pick & Prune review state is temporary client-side state. Saved theme data only receives the generated words or sentence rounds the user keeps.
- Weekly goals, boss challenges, notifications, and reminders are connected. Changes in one area can affect behavior in the others.
- Themes are reused across study, solo practice, duels, and weekly goals, so content changes can have effects in multiple surfaces.

## Risks And Active Decisions

- French and German recordings are unverified. Both TTS providers get plain text without a language setting, and the default Resemble voice and preset were set up for Spanish. ElevenLabs documents `language_code` as not supported for `eleven_multilingual_v2`, the model used here. Resemble documents SSML with `xml:lang` for its separate `/synthesize` endpoint, and `<lang>` only if the voice supports the language. It does not say whether the clips endpoint used here accepts markup. Its older voice models have reached end of life, and voices not upgraded to Resemble Ultra can no longer generate audio. Check the configured voice in the Resemble account, for Spanish too. Listen to a few recordings before relying on them. If a language setting is added later, add the language to the live clip cache key in `hooks/useTTS.ts` too: "la radio" is spelled the same in Spanish and French.
- The French and German prompts and rules are covered by tests with fixed model answers, not by a run against the real model.
- Product positioning is still unsettled. The current experience is more collaborative than the name "Language Duel" suggests.
- Naming tension matters: some code and UI language still lean competitive, while the broader product thesis is moving toward learning together.
- AI should be careful not to over-optimize for one play style. The app supports in-app play, solo play, and side-by-side real-life learning rhythms.
- Sabotage design principle: a sabotage must **hinder, not deny**. Sending a sabotage does not pause or add time to the question clock, so the target's timer keeps running. The shipped sabotages (sticky, ping-pong, trampoline, reverse) only add friction — the target can still answer immediately. A "math gate" sabotage (a full-screen overlay that blocked the answers until the target solved a few math problems) was prototyped and then removed: sent late, it could run the target's clock out entirely and force an auto-timeout, making it categorically more powerful than every other sabotage. Do not add hard-blocking sabotages unless they also protect the target's ability to answer (e.g. pausing the timer while the block is up).

## How AI Should Maintain This Doc

- This file exists only for AI agents working in this repo. The user does not read or review it.
- Agents decide what to track here and edit it without asking. Record what a future agent needs to get oriented: product intent, architecture, data-model shape, lifecycles, and decisions the code does not make obvious.
- Keep it compact and high-signal. If information is already clear from code or tests, this file should usually point to the concept rather than restate implementation detail.

### Quality checks

Coverage, CRAP metrics, and mutation tests are manual-only. For a requested
cleanup pass, follow `quality/CLEANUP.md`; the commands are in `quality/README.md`.

Covered regressions: a mutual countdown skip clears its completed countdown;
asynchronous TTS failures return the intended JSON error after refund handling;
word-field regeneration includes the current feedback; late word-generation
results cannot overwrite a cancelled or different edit. These are automated
code-level checks. Real app/device interaction is reserved for the maintainer.

Goal date editing keeps local edits until the selected goal or its persisted end
date changes.

Cross-kind duel reveals initialize a fresh countdown before resolving it, including
when the previous reveal finished at zero. Word-theme audio generation discards
late responses after the selection changes, local edits begin, or the editor
unmounts, so the refreshed theme cannot replace a different selection or newer
edits. Word and sentence theme headers share their naming, sharing, and audio
controls; each retains its own add-item action.

### Audit cleanup (September 2026)

- Word and sentence theme audio generation share one lifecycle. Results from a previous selection or from before local edits are ignored after both generation and refresh.
- Theme access keeps its ownership, session, draft-goal, and friend-sharing rules. Owned themes skip relationship reads; batch selections reuse history and friendship reads within the request.
- Account deletion cleans up unreferenced audio for removed themes and goal snapshots while preserving audio referenced by retained snapshots. Storage cleanup requires the actual mutation storage API.
- Duel goal completion uses the scheduled internal mutations. Unused public recovery and direct friend-request resolution mutations were removed; friend requests resolve through their notifications.
- Email logs are scoped to challenges or weekly goals. Missing required source context is rejected; unused duel/session scopes and broad trigger-only deduplication were removed.
- Obsolete helper APIs, unused schema indexes, the unused solo final-stats field/status, and starter assets were removed. Validation tests exercise the production collectors and analyzers.
- Sentence repair cards describe missing/misaligned meanings and invalid free-word positions explicitly.
