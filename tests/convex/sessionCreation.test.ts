import { describe, expect, it } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import {
  challengeToDuelSourceFields,
  buildChallengeInvite,
  buildDuelSession,
  buildSoloPracticeSession,
} from "@/convex/helpers/sessionCreation";
import { SPANISH_PLAYERS, themesFromSessionItems } from "@/tests/testUtils/languageFixtures";
import type { SessionItem, SessionSentenceItem, SessionWordItem } from "@/lib/sessionItems";

const sessionItems: SessionWordItem[] = [
  {
    kind: "word" as const, word: "cat",
    answer: "gato",
    wrongAnswers: ["perro", "pez", "pajaro"],
    themeId: "theme_1" as Id<"themes">,
    themeName: "Animals",
  },
  {
    kind: "word" as const, word: "dog",
    answer: "perro",
    wrongAnswers: ["gato", "pez", "pajaro"],
    themeId: "theme_1" as Id<"themes">,
    themeName: "Animals",
  },
  {
    kind: "word" as const, word: "bread",
    answer: "pan",
    wrongAnswers: ["agua", "carne", "leche"],
    themeId: "theme_2" as Id<"themes">,
    themeName: "Food",
  },
];

const sentenceSessionItem: SessionSentenceItem = {
  kind: "sentence",
  englishPrompt: "I eat bread",
  targetSentence: "Yo como pan",
  wordMeanings: ["I", "eat", "bread"],
  freeWordPositions: [],
  distractors: ["tú", "bebes", "leche"],
  ttsStorageId: "storage_sentence_1" as Id<"_storage">,
  themeId: "theme_3" as Id<"themes">,
  themeName: "Sentences",
};

function requireSpanishDeck(session: ReturnType<typeof buildDuelSession>) {
  const deck = session.decks.es;
  if (!deck) throw new Error("expected a Spanish deck");
  return deck;
}

describe("session creation helpers", () => {
  it("builds pending challenge invites without gameplay state", () => {
    const result = buildChallengeInvite({ languages: SPANISH_PLAYERS,
      challengerId: "user_1" as Id<"users">,
      opponentId: "user_2" as Id<"users">,
      themeIds: ["theme_1" as Id<"themes">, "theme_1" as Id<"themes">],
      sourceType: "normal",
      duelMode: "pvp",
      createdAt: 123,
    });

    expect(result).toMatchObject({
      challengerId: "user_1",
      opponentId: "user_2",
      status: "pending",
      sourceType: "normal",
      duelMode: "pvp",
      duelDifficultyPreset: "easy",
      createdAt: 123,
    });
    expect(result.themeIds).toEqual(["theme_1"]);
    expect("sessionItems" in result).toBe(false);
    expect("decks" in result).toBe(false);
  });

  it("builds active duel sessions with shuffled order and question snapshots", () => {
    const result = buildDuelSession({
      challengeId: "challenge_1" as Id<"challenges">,
      challengerId: "user_1" as Id<"users">,
      opponentId: "user_2" as Id<"users">,
      themes: themesFromSessionItems(sessionItems), languages: SPANISH_PLAYERS,
      sourceType: "boss",
      weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
      bossType: "mini",
      livesTotal: 3,
      livesRemaining: 3,
      duelDifficultyPreset: "medium",
      duelMode: "pve",
      createdAt: 456,
    });

    expect(result.status).toBe("active");
    expect(result.themeIds).toEqual(["theme_1", "theme_2"]);
    expect(result.decks.es?.sessionItems).toHaveLength(3);
    expect(result.itemOrder).toHaveLength(3);
    expect([...result.itemOrder].sort((a, b) => a - b)).toEqual([0, 1, 2]);
    expect(requireSpanishDeck(result).duelQuestions).toHaveLength(3);
    const firstQuestion = requireSpanishDeck(result).duelQuestions[0];
    if (firstQuestion.kind !== "word") throw new Error("expected word question");
    expect(firstQuestion.options).toHaveLength(4);
    expect(result.duelDifficultyPreset).toBe("medium");
    expect(result.duelMode).toBe("pve");
    expect(result.hintPoolUsed).toEqual([]);
    expect(result.currentQuestionHintFired).toBe(false);
    expect(result.challengerScore).toBe(0);
    expect(result.opponentScore).toBe(0);
    expect(result.challengerPerfectRun).toBe(true);
    expect(result.opponentPerfectRun).toBe(true);
    expect(result.questionStartTime).toBe(456);
    expect(typeof result.seed).toBe("number");
  });

  it("builds relay duel sessions with turn state and flat-point 6-option questions", () => {
    const relayWords: SessionWordItem[] = [
      { kind: "word" as const, word: "cat", answer: "gato", wrongAnswers: ["a", "b", "c", "d", "e"], themeId: "theme_1" as Id<"themes">, themeName: "Animals" },
      { kind: "word" as const, word: "dog", answer: "perro", wrongAnswers: ["a", "b", "c", "d", "e"], themeId: "theme_1" as Id<"themes">, themeName: "Animals" },
    ];

    const result = buildDuelSession({
      challengerId: "user_1" as Id<"users">,
      opponentId: "user_2" as Id<"users">,
      themes: themesFromSessionItems(relayWords), languages: SPANISH_PLAYERS,
      sourceType: "normal",
      duelMode: "relay",
      createdAt: 1,
    });

    expect(result.duelMode).toBe("relay");
    expect(result.relayPicker).toBe("challenger");
    expect(result.relayPhase).toBe("pick");
    expect(result.relayResolvedIndices).toEqual([]);
    expect(result.relayHardUpgradeIndices).toEqual([]);
    expect(result.relayHardBudget).toEqual({ challenger: 1, opponent: 1 });
    expect(requireSpanishDeck(result).relayHardQuestions).toHaveLength(2);
    // Base and hard relay snapshots are both 6 options, worth a flat point.
    const baseQ = requireSpanishDeck(result).duelQuestions[0];
    const hardQ = requireSpanishDeck(result).relayHardQuestions?.[0];
    if (baseQ.kind !== "word") throw new Error("expected word question");
    if (!hardQ || hardQ.kind !== "word") throw new Error("expected word question");
    expect(baseQ.options).toHaveLength(6);
    expect(baseQ.points).toBe(1);
    expect(hardQ.options).toHaveLength(6);
    expect(hardQ.points).toBe(1);
  });

  it("builds relay duel sessions with mixed word + sentence items", () => {
    const mixedItems: SessionItem[] = [
      sessionItems[0],
      sentenceSessionItem,
    ];

    const result = buildDuelSession({
      challengerId: "user_1" as Id<"users">,
      opponentId: "user_2" as Id<"users">,
      themes: themesFromSessionItems(mixedItems), languages: SPANISH_PLAYERS,
      sourceType: "normal",
      duelMode: "relay",
      createdAt: 1,
    });

    // The sentence position is present in both the base and hard sets, with an
    // identical pool (never 🔥-upgraded → served board == validated board).
    const sentenceBaseIndex = result.itemOrder?.findIndex(
      (sessionIndex) => mixedItems[sessionIndex].kind === "sentence"
    );
    expect(sentenceBaseIndex).toBeGreaterThanOrEqual(0);
    const base = requireSpanishDeck(result).duelQuestions?.[sentenceBaseIndex as number];
    const hard = requireSpanishDeck(result).relayHardQuestions?.[sentenceBaseIndex as number];
    if (base?.kind !== "sentence" || hard?.kind !== "sentence") {
      throw new Error("expected sentence questions in both sets");
    }
    expect(base.tilePool).toEqual(hard.tilePool);
  });

  it("builds Tag Team duel sessions with sentence-only turn state", () => {
    const sentenceItems: SessionItem[] = [
      {
        kind: "sentence",
        englishPrompt: "I eat bread",
        targetSentence: "Yo como pan",
        wordMeanings: ["I", "eat", "bread"],
        freeWordPositions: [],
        distractors: ["tú", "bebes"],
        themeId: "theme_2" as Id<"themes">,
        themeName: "Sentences",
      },
    ];

    const result = buildDuelSession({
      challengerId: "user_1" as Id<"users">,
      opponentId: "user_2" as Id<"users">,
      themes: themesFromSessionItems(sentenceItems), languages: SPANISH_PLAYERS,
      sourceType: "normal",
      duelMode: "tbt",
      createdAt: 1,
    });

    expect(result.duelMode).toBe("tbt");
    expect(result.tbtTurn).toBe("challenger");
    expect(result.relayPhase).toBeUndefined();
    expect(requireSpanishDeck(result).duelQuestions).toHaveLength(1);
    expect(requireSpanishDeck(result).duelQuestions[0].kind).toBe("sentence");
  });

  it("rejects Tag Team duel sessions with word entries", () => {
    expect(() =>
      buildDuelSession({
        challengerId: "user_1" as Id<"users">,
        opponentId: "user_2" as Id<"users">,
        themes: themesFromSessionItems(sessionItems), languages: SPANISH_PLAYERS,
        sourceType: "normal",
        duelMode: "tbt",
        createdAt: 1,
      })
    ).toThrow("Tag Team duels require an all-sentence deck");
  });

  it("omits relay state for non-relay duels", () => {
    const result = buildDuelSession({
      challengerId: "user_1" as Id<"users">,
      opponentId: "user_2" as Id<"users">,
      themes: themesFromSessionItems(sessionItems), languages: SPANISH_PLAYERS,
      sourceType: "normal",
      duelMode: "pvp",
      createdAt: 1,
    });

    expect(result.relayPicker).toBeUndefined();
    expect(result.relayPhase).toBeUndefined();
    expect(requireSpanishDeck(result).relayHardQuestions).toBeUndefined();
    expect(result.relayHardBudget).toBeUndefined();
  });

  it("builds persisted solo-practice sessions without challenge or duel fields", () => {
    const result = buildSoloPracticeSession({ language: "es",
      userId: "user_1" as Id<"users">,
      sessionItems,
      sourceType: "spaced_repetition",
      weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
      spacedRepetitionStep: 2,
      startsInLearning: true,
      createdAt: 789,
    });

    expect(result).toMatchObject({
      userId: "user_1",
      sourceType: "spaced_repetition",
      weeklyGoalId: "goal_1",
      spacedRepetitionStep: 2,
      status: "learning",
      createdAt: 789,
    });
    expect(result.themeIds).toEqual(["theme_1", "theme_2"]);
    expect(result.sessionItems).toHaveLength(3);
    expect("currentItemIndex" in result).toBe(false);
    expect("questionStartTime" in result).toBe(false);
    expect("seed" in result).toBe(false);
    expect("challengerId" in result).toBe(false);
    expect("opponentId" in result).toBe(false);
    expect("decks" in result).toBe(false);
  });

  it("builds boss solo-practice sessions with mixed word + sentence items", () => {
    const mixedItems: SessionItem[] = [sessionItems[0], sentenceSessionItem];

    const result = buildSoloPracticeSession({ language: "es",
      userId: "user_1" as Id<"users">,
      sessionItems: mixedItems,
      sourceType: "boss",
      weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
      bossType: "big",
      startsInLearning: true,
      createdAt: 789,
    });

    expect(result).toMatchObject({
      userId: "user_1",
      sourceType: "boss",
      weeklyGoalId: "goal_1",
      bossType: "big",
      status: "learning",
      createdAt: 789,
    });
    expect(result.themeIds).toEqual(["theme_1", "theme_3"]);
    expect(result.sessionItems.map((item) => item.kind)).toEqual(["word", "sentence"]);
  });

  it("builds spaced-repetition solo practice with sentence items", () => {
    const result = buildSoloPracticeSession({ language: "es",
      userId: "user_1" as Id<"users">,
      sessionItems: [sentenceSessionItem],
      sourceType: "spaced_repetition",
      weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
      spacedRepetitionStep: 1,
      startsInLearning: true,
      createdAt: 789,
    });

    expect(result).toMatchObject({
      userId: "user_1",
      sourceType: "spaced_repetition",
      weeklyGoalId: "goal_1",
      spacedRepetitionStep: 1,
      status: "learning",
      createdAt: 789,
    });
    expect(result.themeIds).toEqual(["theme_3"]);
    expect(result.sessionItems).toEqual([sentenceSessionItem]);
  });

  it("rejects empty inputs at each creation boundary", () => {
    expect(() =>
      buildChallengeInvite({ languages: SPANISH_PLAYERS,
        challengerId: "user_1" as Id<"users">,
        opponentId: "user_1" as Id<"users">,
        themeIds: ["theme_1" as Id<"themes">],
        sourceType: "normal",
        duelMode: "pvp",
        createdAt: 1,
      })
    ).toThrow("Cannot challenge yourself");

    expect(() =>
      buildChallengeInvite({ languages: SPANISH_PLAYERS,
        challengerId: "user_1" as Id<"users">,
        opponentId: "user_2" as Id<"users">,
        themeIds: [],
        sourceType: "normal",
        duelMode: "pvp",
        createdAt: 1,
      })
    ).toThrow("Challenge requires at least one theme");

    expect(() =>
      buildDuelSession({
        challengerId: "user_1" as Id<"users">,
        opponentId: "user_2" as Id<"users">,
        themes: themesFromSessionItems([]), languages: SPANISH_PLAYERS,
        sourceType: "normal",
        duelMode: "pvp",
        createdAt: 1,
      })
    ).toThrow("Duel requires at least one session item");

    expect(() =>
      buildSoloPracticeSession({ language: "es",
        userId: "user_1" as Id<"users">,
        sessionItems: [],
        sourceType: "weekly_goal",
        weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
        startsInLearning: false,
        createdAt: 1,
      })
    ).toThrow("Solo practice requires at least one session item");
  });
});

describe("session source field boundaries", () => {
  it.each([
    [{ sourceType: "normal" }, { sourceType: "normal" }],
    [{ sourceType: "boss", weeklyGoalId: "goal", bossType: "big" }, { sourceType: "boss", weeklyGoalId: "goal", bossType: "big" }],
    [{ sourceType: "spaced_repetition", weeklyGoalId: "goal", spacedRepetitionStep: 2 }, { sourceType: "spaced_repetition", weeklyGoalId: "goal", spacedRepetitionStep: 2 }],
  ])("narrows %j to its valid duel source", (input, expected) => {
    expect(challengeToDuelSourceFields(input as Parameters<typeof challengeToDuelSourceFields>[0])).toEqual(expected);
  });
  it.each([
    { sourceType: "boss" }, { sourceType: "boss", weeklyGoalId: "goal" },
    { sourceType: "spaced_repetition" }, { sourceType: "spaced_repetition", weeklyGoalId: "goal" },
  ])("rejects missing challenge source fields %j", source => {
    expect(() => challengeToDuelSourceFields(source as Parameters<typeof challengeToDuelSourceFields>[0])).toThrow(/missing source fields/);
  });
  it.each([
    [{ sourceType: "normal", weeklyGoalId: "goal" }, "Normal duel sessions cannot include"],
    [{ sourceType: "normal", bossType: "mini" }, "Normal duel sessions cannot include"],
    [{ sourceType: "normal", spacedRepetitionStep: 0 }, "Normal duel sessions cannot include"],
    [{ sourceType: "boss", bossType: "mini" }, "require weeklyGoalId"],
    [{ sourceType: "boss", weeklyGoalId: "goal" }, "require bossType"],
    [{ sourceType: "boss", weeklyGoalId: "goal", bossType: "mini", spacedRepetitionStep: 1 }, "cannot include spacedRepetitionStep"],
    [{ sourceType: "spaced_repetition", weeklyGoalId: "goal" }, "require spacedRepetitionStep"],
    [{ sourceType: "spaced_repetition", weeklyGoalId: "goal", spacedRepetitionStep: 1, bossType: "mini" }, "cannot include bossType"],
  ])("rejects inconsistent duel source %j", (source, message) => {
    expect(() => buildDuelSession({ challengerId: "a", opponentId: "b", duelMode: "pvp", createdAt: 1, themes: themesFromSessionItems(sessionItems), languages: SPANISH_PLAYERS, ...source } as Parameters<typeof buildDuelSession>[0])).toThrow(message as string);
  });
  it.each([
    [{ sourceType: "weekly_goal", bossType: "mini" }, "cannot include boss or repetition fields"],
    [{ sourceType: "weekly_goal", spacedRepetitionStep: 1 }, "cannot include boss or repetition fields"],
    [{ sourceType: "boss" }, "requires bossType"],
    [{ sourceType: "boss", bossType: "big", spacedRepetitionStep: 1 }, "cannot include spacedRepetitionStep"],
    [{ sourceType: "spaced_repetition", bossType: "big", spacedRepetitionStep: 1 }, "cannot include bossType"],
    [{ sourceType: "spaced_repetition" }, "requires spacedRepetitionStep"],
  ])("rejects inconsistent solo source %j", (source, message) => {
    expect(() => buildSoloPracticeSession({ language: "es", userId: "user", weeklyGoalId: "goal", sessionItems, startsInLearning: false, createdAt: 1, ...source } as Parameters<typeof buildSoloPracticeSession>[0])).toThrow(message as string);
  });
});
