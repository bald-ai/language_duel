/**
 * Two friends, Alice and Bob, playing duels through the real server functions.
 * Every helper goes through a mutation or a query, the way the app does.
 */

import type { Doc, Id } from "@/convex/_generated/dataModel";
import * as challenges from "@/convex/challenges";
import { getDuel } from "@/convex/duels";
import * as gameplay from "@/convex/gameplay";
import * as ownWordsChallenges from "@/convex/ownWordsChallenges";
import * as relayDuel from "@/convex/relayDuel";
import { tbtTap } from "@/convex/tbtDuel";
import type { ViewerSafeDuel } from "@/convex/helpers/viewerSafeDuel";
import type { DuelMode } from "@/lib/duelMode";
import type { DuelDifficultyPreset } from "@/lib/difficultyUtils";
import { getPlayerDeck, type PlayerLanguages } from "@/lib/duel/decks";
import type { DuelRole } from "@/lib/duelRole";
import type { LearningLanguage } from "@/lib/languages";
import type { ThemeSentenceRound, ThemeWord } from "@/lib/themes/languageVersions";
import {
  MULTILINGUAL_SENTENCES,
  MULTILINGUAL_WORDS,
} from "@/tests/testUtils/multilingualThemes";
import { ConvexBackend } from "./convexBackend";

export const ROLES: readonly DuelRole[] = ["challenger", "opponent"];

export function otherRole(role: DuelRole): DuelRole {
  return role === "challenger" ? "opponent" : "challenger";
}

export class DuelTable {
  readonly backend = new ConvexBackend();
  readonly alice = this.addUser("alice");
  readonly bob = this.addUser("bob");

  constructor() {
    const createdAt = Date.now();
    this.backend.insert("friends", { userId: this.alice, friendId: this.bob, createdAt });
    this.backend.insert("friends", { userId: this.bob, friendId: this.alice, createdAt });
  }

  private addUser(name: string): Id<"users"> {
    return this.backend.insert("users", {
      clerkId: `clerk_${name}`,
      email: `${name}@example.test`,
      nickname: name,
      llmCreditsRemaining: 100,
      ttsGenerationsRemaining: 100,
      creditsMonth: "2026-12",
    });
  }

  addWordTheme(
    words: ThemeWord[] = MULTILINGUAL_WORDS,
    name = "TOWN",
    ownerId = this.alice
  ): Id<"themes"> {
    return this.backend.insert("themes", {
      name,
      description: name,
      contentType: "word",
      wordType: "nouns",
      words,
      createdAt: Date.now(),
      ownerId,
      visibility: "private",
    });
  }

  addSentenceTheme(
    sentenceRounds: ThemeSentenceRound[] = MULTILINGUAL_SENTENCES,
    name = "MORNING",
    ownerId = this.alice
  ): Id<"themes"> {
    return this.backend.insert("themes", {
      name,
      description: name,
      contentType: "sentence",
      sentenceRounds,
      createdAt: Date.now(),
      ownerId,
      visibility: "private",
    });
  }

  /** Alice invites Bob. */
  invite(
    themeIds: Id<"themes">[],
    languages: PlayerLanguages,
    duelMode: DuelMode,
    duelDifficultyPreset: DuelDifficultyPreset = "easy"
  ): Promise<Id<"challenges">> {
    return this.backend.run(challenges.createChallenge, this.alice, {
      opponentId: this.bob,
      themeIds,
      languages,
      duelMode,
      duelDifficultyPreset,
    });
  }

  /** The invited player accepts, in the language of the invite unless they pick another. */
  async accept(challengeId: Id<"challenges">, language?: LearningLanguage): Promise<DuelGame> {
    const { duelId } = await this.backend.run<object, { duelId: Id<"duels"> }>(
      challenges.acceptChallenge,
      this.backend.get(challengeId).opponentId,
      { challengeId, language }
    );
    return new DuelGame(this, duelId);
  }

  async start(
    themeIds: Id<"themes">[],
    languages: PlayerLanguages,
    duelMode: DuelMode,
    duelDifficultyPreset?: DuelDifficultyPreset
  ): Promise<DuelGame> {
    return this.accept(await this.invite(themeIds, languages, duelMode, duelDifficultyPreset));
  }

  /** Alice invites Bob to an own-words duel with her side only. */
  inviteOwnWords(
    themeIds: Id<"themes">[],
    language: LearningLanguage,
    duelDifficultyPreset: DuelDifficultyPreset = "easy"
  ): Promise<Id<"challenges">> {
    return this.backend.run(ownWordsChallenges.createOwnWordsChallenge, this.alice, {
      opponentId: this.bob,
      themeIds,
      language,
      duelDifficultyPreset,
    });
  }

  /** Bob accepts with his own language and themes. */
  async acceptOwnWords(
    challengeId: Id<"challenges">,
    themeIds: Id<"themes">[],
    language: LearningLanguage
  ): Promise<DuelGame> {
    const { duelId } = await this.backend.run<object, { duelId: Id<"duels"> }>(
      ownWordsChallenges.acceptOwnWordsChallenge,
      this.bob,
      { challengeId, language, themeIds }
    );
    return new DuelGame(this, duelId);
  }

  async startSelfDuel(themeIds: Id<"themes">[], language: LearningLanguage): Promise<DuelGame> {
    const { duelId } = await this.backend.run<object, { duelId: Id<"duels"> }>(
      challenges.createSelfDuel,
      this.alice,
      { themeIds, language }
    );
    return new DuelGame(this, duelId);
  }
}

export class DuelGame {
  constructor(
    readonly table: DuelTable,
    readonly duelId: Id<"duels">
  ) {}

  /** The stored duel, answer keys included. */
  get stored(): Doc<"duels"> {
    return this.table.backend.get(this.duelId);
  }

  private userOf(role: DuelRole): Id<"users"> {
    return role === "challenger" ? this.stored.challengerId : this.stored.opponentId;
  }

  act<TResult = unknown>(role: DuelRole, mutation: unknown, args: object = {}): Promise<TResult> {
    return this.table.backend.run(mutation, this.userOf(role), { duelId: this.duelId, ...args });
  }

  /** Exactly what a player's client receives. */
  async view(role: DuelRole): Promise<ViewerSafeDuel> {
    const result = await this.act<{ duel: ViewerSafeDuel } | null>(role, getDuel);
    if (!result) throw new Error(`${role} cannot see the duel`);
    return result.duel;
  }

  question(role: DuelRole, position = this.stored.currentItemIndex) {
    return getPlayerDeck(this.stored, role).duelQuestions[position];
  }

  private storedItem(role: DuelRole, position: number) {
    return getPlayerDeck(this.stored, role).sessionItems[this.stored.itemOrder[position]];
  }

  recordingId(role: DuelRole, position: number): string {
    const { ttsStorageId } = this.storedItem(role, position);
    if (!ttsStorageId) throw new Error("The test themes should have recordings");
    return ttsStorageId;
  }

  /** What the item at a position is called in a player's language, as stored. */
  storedAnswer(role: DuelRole, position: number): string {
    const item = this.storedItem(role, position);
    return item.kind === "word" ? item.answer : item.targetSentence;
  }

  /** The tiles that build a player's sentence, in order. */
  solutionTiles(role: DuelRole, position = this.stored.currentItemIndex): number[] {
    const question = this.question(role, position);
    if (question.kind !== "sentence") throw new Error(`Position ${position} is not a sentence`);
    const used = new Set<number>();
    return question.targetSentence.split(" ").map((word) => {
      const tileIndex = question.tilePool.findIndex(
        (tile, index) => !used.has(index) && tile.toLowerCase() === word.toLowerCase()
      );
      if (tileIndex === -1) throw new Error(`No tile for "${word}" in ${question.tilePool}`);
      used.add(tileIndex);
      return tileIndex;
    });
  }

  /** Answer the current PvP or PvE round correctly, in the player's own language. */
  async answerCorrectly(role: DuelRole): Promise<void> {
    const questionIndex = this.stored.currentItemIndex;
    const question = this.question(role);
    if (question.kind === "word") {
      await this.act(role, gameplay.answerDuel, {
        selectedAnswer: question.correctOption,
        questionIndex,
      });
      return;
    }
    for (const tileIndex of this.solutionTiles(role)) {
      await this.act(role, gameplay.tapSentenceTile, { questionIndex, tileIndex });
    }
    await this.act(role, gameplay.confirmSentenceRound, { questionIndex });
    await this.act(role, gameplay.answerSentenceRound, { questionIndex, timedOut: false });
  }

  /** Answer a word round with a wrong option. */
  async answerWrong(role: DuelRole): Promise<string> {
    const question = this.question(role);
    if (question.kind !== "word") throw new Error("Only word rounds have wrong options");
    const selectedAnswer = question.options.find((option) => option !== question.correctOption);
    if (!selectedAnswer) throw new Error("The question has no wrong option");
    await this.act(role, gameplay.answerDuel, {
      selectedAnswer,
      questionIndex: this.stored.currentItemIndex,
    });
    return selectedAnswer;
  }

  /** The picker hands over the first open item. */
  async relayPick(hardUpgrade = false): Promise<DuelRole> {
    const picker = this.stored.relayPicker!;
    const { relayRemainingPositions } = await this.view(picker);
    await this.act(picker, relayDuel.relayPick, {
      position: relayRemainingPositions[0],
      hardUpgrade,
    });
    return otherRole(picker);
  }

  async relayAnswerCorrectly(answerer: DuelRole): Promise<void> {
    const position = this.stored.relayAssignedIndex!;
    const isHard = this.stored.relayHardUpgradeIndices?.includes(position);
    const deck = getPlayerDeck(this.stored, answerer);
    const question = isHard ? deck.relayHardQuestions![position] : deck.duelQuestions[position];
    if (question.kind === "word") {
      await this.act(answerer, relayDuel.relayAnswer, { value: question.correctOption });
      return;
    }
    for (const tileIndex of this.solutionTiles(answerer, position)) {
      await this.act(answerer, relayDuel.relaySentenceTap, { tileIndex });
    }
    await this.act(answerer, relayDuel.relaySentenceConfirm);
  }

  relayAdvance(answerer: DuelRole): Promise<unknown> {
    return this.act(answerer, relayDuel.relayAdvance);
  }

  /** Whoever's turn it is places the next correct tile on their Tag Team board. */
  async tagTeamTap(boardRole: DuelRole): Promise<DuelRole> {
    const { currentItemIndex, sentenceProgress, tbtTurn } = this.stored;
    const board = sentenceProgress?.find(
      (row) => row.questionIndex === currentItemIndex && row.role === boardRole
    );
    const placed = board?.placedTileIndices.length ?? 0;
    await this.act(tbtTurn!, tbtTap, { tileIndex: this.solutionTiles(boardRole)[placed] });
    return tbtTurn!;
  }
}
