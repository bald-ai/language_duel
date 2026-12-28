import { beforeEach, describe, expect, it } from "vitest";
import * as challenges from "@/convex/challenges";
import { getDuel } from "@/convex/duels";
import { timeoutAnswer } from "@/convex/gameplay";
import { acceptHint, eliminateOption, requestHint } from "@/convex/hints";
import * as ownWordsChallenges from "@/convex/ownWordsChallenges";
import { sendSabotage } from "@/convex/sabotage";
import { getTheme } from "@/convex/themes";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { getPlayerDeck } from "@/lib/duel/decks";
import type { LearningLanguage } from "@/lib/languages";
import type { ThemeWord } from "@/lib/themes/languageVersions";
import { MULTILINGUAL_SENTENCES, MULTILINGUAL_WORDS } from "@/tests/testUtils/multilingualThemes";
import { expectNoOpenAnswers } from "./testUtils/duelSecrets";
import { DuelTable, ROLES, type DuelGame } from "./testUtils/duelTable";

/** Numbered words in one language, so every string says whose word it is. */
function makeWords(topic: string, count: number, language: LearningLanguage): ThemeWord[] {
  return Array.from({ length: count }, (_, index) => {
    const name = `${topic}-${index + 1}`;
    return {
      word: `${name} in English`,
      versions: {
        [language]: {
          answer: `${language} ${name} right`,
          wrongAnswers: [1, 2, 3, 4, 5, 6].map((wrong) => `${language} ${name} wrong ${wrong}`),
          ttsStorageId: `_storage_${language}_${name}` as Id<"_storage">,
        },
      },
    };
  });
}

type InviteView = {
  challengeId: Id<"challenges">;
  challengerThemeNames: string[];
  challengerRounds: { words: number; sentences: number };
  isChallengerReady: boolean;
  suggestedLanguage: LearningLanguage;
};

let table: DuelTable;
beforeEach(() => {
  table = new DuelTable();
});

const addAliceWords = (count: number, language: LearningLanguage) =>
  table.addWordTheme(makeWords("travel", count, language), "TRAVEL", table.alice);
const addBobWords = (count: number, language: LearningLanguage) =>
  table.addWordTheme(makeWords("kitchen", count, language), "KITCHEN", table.bob);

async function startWordDuel(options: {
  languages: [LearningLanguage, LearningLanguage];
  counts?: [number, number];
}): Promise<DuelGame> {
  const [aliceLanguage, bobLanguage] = options.languages;
  const [aliceCount, bobCount] = options.counts ?? [4, 4];
  const challengeId = await table.inviteOwnWords([addAliceWords(aliceCount, aliceLanguage)], aliceLanguage);
  return table.acceptOwnWords(challengeId, [addBobWords(bobCount, bobLanguage)], bobLanguage);
}

async function playRounds(game: DuelGame): Promise<void> {
  const rounds = game.stored.itemOrder.length;
  for (let round = 0; round < rounds; round++) {
    const [first, second] = round % 2 === 0 ? ROLES : [...ROLES].reverse();
    await expectNoOpenAnswers(game);
    await game.answerCorrectly(first);
    await expectNoOpenAnswers(game);
    await game.answerCorrectly(second);
  }
  await expectNoOpenAnswers(game);
}

describe("playing with your own words", () => {
  it.each([
    ["different languages", ["es", "de"]],
    ["the same language", ["fr", "fr"]],
  ] as const)("gives each player their own words in %s", async (_, languages) => {
    const game = await startWordDuel({ languages: [...languages] });

    const [alice, bob] = [await game.view("challenger"), await game.view("opponent")];
    const prompts = (view: typeof alice) =>
      view.sessionItems.map((item) => (item.kind === "word" ? item.word : item.englishPrompt));
    expect(prompts(alice).every((prompt) => prompt.startsWith("travel"))).toBe(true);
    expect(prompts(bob).every((prompt) => prompt.startsWith("kitchen"))).toBe(true);
    expect(JSON.stringify(alice)).not.toContain("kitchen");
    expect(JSON.stringify(bob)).not.toContain("travel");

    await playRounds(game);

    expect(game.stored.status).toBe("completed");
    expect(game.stored.challengerScore).toBeGreaterThan(0);
    expect(game.stored.challengerScore).toBe(game.stored.opponentScore);
  });

  it("keeps every round equal: same kind, difficulty and points", async () => {
    const aliceThemes = [
      addAliceWords(6, "es"),
      table.addSentenceTheme(MULTILINGUAL_SENTENCES, "MORNING", table.alice),
    ];
    const bobThemes = [
      addBobWords(9, "de"),
      table.addSentenceTheme(MULTILINGUAL_SENTENCES.slice(0, 1), "EVENING", table.bob),
    ];
    const challengeId = await table.inviteOwnWords(aliceThemes, "es", "hard");
    const game = await table.acceptOwnWords(challengeId, bobThemes, "de");

    const summarize = (role: "challenger" | "opponent") =>
      getPlayerDeck(game.stored, role).duelQuestions.map((question) =>
        question.kind === "word"
          ? [question.kind, question.difficulty, question.points, question.options.length]
          : [question.kind]
      );
    expect(summarize("challenger")).toEqual(summarize("opponent"));
    // The shorter list decides per kind: 6 of 9 words and 1 of 2 sentences.
    expect(game.stored.itemOrder).toHaveLength(7);
    expect(summarize("challenger").filter(([kind]) => kind === "sentence")).toHaveLength(1);

    await playRounds(game);
    expect(game.stored.status).toBe("completed");
    expect(game.stored.playedRounds).toHaveLength(7);
  });

  it("never repeats a word when the longer list is cut down", async () => {
    const game = await startWordDuel({ languages: ["es", "es"], counts: [12, 5] });
    const words = getPlayerDeck(game.stored, "challenger").sessionItems.map((item) =>
      item.kind === "word" ? item.word : ""
    );
    expect(words).toHaveLength(5);
    expect(new Set(words).size).toBe(5);
  });

  it("asks both players a word they share in the same round", async () => {
    // Otherwise the partner's finished round gives away a word still to come.
    const [shared, ...others] = MULTILINGUAL_WORDS;
    const aliceTheme = table.addWordTheme([shared, ...makeWords("travel", 5, "fr")], "TRAVEL");
    const bobTheme = table.addWordTheme([...others, ...makeWords("kitchen", 3, "fr"), shared], "TOWN", table.bob);
    const game = await table.acceptOwnWords(
      await table.inviteOwnWords([aliceTheme], "fr"),
      [bobTheme],
      "fr"
    );
    const positionOf = (role: "challenger" | "opponent") =>
      getPlayerDeck(game.stored, role).sessionItems.findIndex(
        (item) => item.kind === "word" && item.word === shared.word
      );
    expect(positionOf("challenger")).toBeGreaterThanOrEqual(0);
    expect(positionOf("challenger")).toBe(positionOf("opponent"));
  });

  it("plays a shared word before a player's second copy of it", async () => {
    // Alice's two themes overlap. Her extra copy must not reveal Bob's word early.
    const [shared, ...others] = MULTILINGUAL_WORDS;
    const aliceThemes = ["TRAVEL", "TRIPS", "TOURS"].map((name) =>
      table.addWordTheme([shared, ...makeWords(name.toLowerCase(), 1, "fr")], name)
    );
    const bobTheme = table.addWordTheme(
      [...others, ...makeWords("kitchen", 5, "fr"), shared],
      "TOWN",
      table.bob
    );
    for (let attempt = 0; attempt < 10; attempt++) {
      const challengeId = await table.inviteOwnWords(aliceThemes, "fr");
      const game = await table.acceptOwnWords(challengeId, [bobTheme], "fr");
      const firstRoundWithShared = (role: "challenger" | "opponent") =>
        getPlayerDeck(game.stored, role).sessionItems.findIndex(
          (item) => item.kind === "word" && item.word === shared.word
        );
      expect(firstRoundWithShared("challenger")).toBe(firstRoundWithShared("opponent"));
    }
  });

  it("shows both sides of a round once both have answered, and keeps them for the results", async () => {
    const game = await startWordDuel({ languages: ["es", "fr"], counts: [2, 2] });

    const wrongOption = await game.answerWrong("challenger");
    expect((await game.view("challenger")).ownWordsRounds).toEqual([]);
    expect((await game.view("opponent")).ownWordsRounds).toEqual([]);

    await game.answerCorrectly("opponent");
    const aliceSide = {
      prompt: expect.stringMatching(/^travel/),
      answer: game.storedAnswer("challenger", 0),
      pickedOption: wrongOption,
      isCorrect: false,
    };
    const bobSide = {
      prompt: expect.stringMatching(/^kitchen/),
      answer: game.storedAnswer("opponent", 0),
      pickedOption: game.storedAnswer("opponent", 0),
      isCorrect: true,
    };
    expect((await game.view("challenger")).ownWordsRounds).toEqual([{ viewer: aliceSide, partner: bobSide }]);
    expect((await game.view("opponent")).ownWordsRounds).toEqual([{ viewer: bobSide, partner: aliceSide }]);

    // Running out of time leaves no pick behind.
    await game.act("challenger", timeoutAnswer, { questionIndex: 1 });
    await game.answerCorrectly("opponent");
    const { ownWordsRounds } = await game.view("opponent");
    expect(game.stored.status).toBe("completed");
    expect(ownWordsRounds).toHaveLength(2);
    expect(ownWordsRounds?.[1].partner).toMatchObject({ pickedOption: null, isCorrect: false });
  });

  it("does not show unplayed rounds when the duel is stopped", async () => {
    const game = await startWordDuel({ languages: ["es", "fr"] });
    await game.answerCorrectly("challenger");
    await game.answerCorrectly("opponent");
    table.backend.patch(game.duelId, { status: "stopped" });

    const view = await game.view("challenger");
    expect(view.ownWordsRounds).toHaveLength(1);
    expect(JSON.stringify(view)).not.toContain(game.storedAnswer("opponent", 1));
  });

  it("lets a sabotage hit the other player", async () => {
    const game = await startWordDuel({ languages: ["es", "fr"] });
    await game.act("challenger", sendSabotage, { effect: "sticky" });
    expect(await game.view("opponent")).toMatchObject({ opponentSabotage: { effect: "sticky" } });
  });

  it("only names the viewer's own themes", async () => {
    const game = await startWordDuel({ languages: ["es", "fr"] });
    const forAlice = await game.act("challenger", getDuel);
    expect(forAlice).toMatchObject({ themeSummary: "TRAVEL", themes: [{ name: "TRAVEL" }] });
  });
});

describe("asking for help", () => {
  it.each([["es", "fr"], ["de", "de"]] as const)(
    "takes away two options without showing them to the helper (%s, %s)",
    async (...languages) => {
      const game = await startWordDuel({ languages: [...languages] });
      const question = game.question("opponent");
      if (question.kind !== "word") throw new Error("Expected a word");
      await game.answerCorrectly("challenger");
      await game.act("opponent", requestHint);
      const startedAt = game.stored.questionStartTime!;
      await game.act("challenger", acceptHint);

      expect(game.stored.questionTimerPausedAt).toBeUndefined();
      expect(game.stored.questionStartTime).toBeGreaterThan(startedAt);
      const { eliminatedOptions } = await game.view("opponent");
      expect(eliminatedOptions).toHaveLength(2);
      expect(eliminatedOptions).not.toContain(question.correctOption);

      await expectNoOpenAnswers(game);
      const helper = await game.view("challenger");
      expect(helper.hintRequesterQuestion).toBeNull();
      expect(helper.eliminatedOptions).toBeUndefined();
      await expect(
        game.act("challenger", eliminateOption, { option: question.correctOption })
      ).rejects.toThrow("The game removes the options");

      const before = game.stored.challengerScore;
      await game.answerCorrectly("opponent");
      expect(game.stored.challengerScore).toBe(before + 0.5);
    }
  );
});

describe("the challenge", () => {
  const listInvites = (userId: Id<"users">) =>
    table.backend.run<object, InviteView[]>(ownWordsChallenges.getPendingOwnWordsInvites, userId, {});

  it("tells the friend what they are up against and marks the invite", async () => {
    const challengeId = await table.inviteOwnWords([addAliceWords(4, "es")], "es");
    expect(await listInvites(table.bob)).toEqual([
      expect.objectContaining({
        challengeId,
        challengerLanguage: "es",
        challengerThemeNames: ["TRAVEL"],
        challengerRounds: { words: 4, sentences: 0 },
        isChallengerReady: true,
        suggestedLanguage: "es",
        duelDifficultyPreset: "easy",
      }),
    ]);
    expect(await listInvites(table.alice)).toEqual([]);
    expect(table.backend.all("notifications")[0].payload).toMatchObject({
      ownWords: true,
      themeName: "TRAVEL",
      duelMode: "pvp",
    });
  });

  it("stays out of the usual challenge flow", async () => {
    const challengeId = await table.inviteOwnWords([addAliceWords(4, "es")], "es");
    expect(await table.backend.run(challenges.getPendingChallenges, table.bob, {})).toEqual([]);
    expect(await table.backend.run(challenges.getInviteLanguageOptions, table.bob, { challengeId })).toBeNull();
    await expect(table.accept(challengeId)).rejects.toThrow("Pick your own words");
    const notificationId = table.backend.all("notifications")[0]._id;
    await expect(
      table.backend.run(challenges.acceptChallengeFromNotification, table.bob, { notificationId })
    ).rejects.toThrow("Pick your own words");
    expect(table.backend.get(challengeId).status).toBe("pending");
  });

  it("cannot turn a usual challenge into an own-words one", async () => {
    const themeId = table.addWordTheme();
    const challengeId = await table.invite([themeId], { challenger: "es", opponent: "fr" }, "pvp");
    expect(await listInvites(table.bob)).toEqual([]);
    await expect(table.acceptOwnWords(challengeId, [addBobWords(3, "fr")], "fr")).rejects.toThrow(
      "Both players answer the same words"
    );
  });

  it("is declined and cancelled like any other", async () => {
    const themeId = addAliceWords(4, "es");
    const declined = await table.inviteOwnWords([themeId], "es");
    await table.backend.run(challenges.declineChallenge, table.bob, { challengeId: declined });
    const cancelled = await table.inviteOwnWords([themeId], "es");
    await table.backend.run(challenges.cancelChallenge, table.alice, { challengeId: cancelled });
    expect(await listInvites(table.bob)).toEqual([]);
    expect(table.backend.all("notifications").map((row) => row.status)).toEqual(["dismissed", "dismissed"]);
  });

  it("only lets the friend accept, and only once", async () => {
    const challengeId = await table.inviteOwnWords([addAliceWords(4, "es")], "es");
    const args = { challengeId, language: "es", themeIds: [addBobWords(4, "es")] };
    await expect(
      table.backend.run(ownWordsChallenges.acceptOwnWordsChallenge, table.alice, args)
    ).rejects.toThrow("Only the invited opponent");
    await table.backend.run(ownWordsChallenges.acceptOwnWordsChallenge, table.bob, args);
    await expect(
      table.backend.run(ownWordsChallenges.acceptOwnWordsChallenge, table.bob, args)
    ).rejects.toThrow("no longer pending");
    expect(table.backend.all("duels")).toHaveLength(1);
  });

  it("refuses words against sentences and says what is missing", async () => {
    const challengeId = await table.inviteOwnWords([addAliceWords(4, "es")], "es");
    const sentences = table.addSentenceTheme(MULTILINGUAL_SENTENCES, "MORNING", table.bob);
    await expect(table.acceptOwnWords(challengeId, [sentences], "fr")).rejects.toThrow(
      "Your friend brings 4 words"
    );
  });

  it("checks each theme only in the language of the player who brings it", async () => {
    await expect(table.inviteOwnWords([addAliceWords(4, "es")], "de")).rejects.toThrow("not in German yet");
    const challengeId = await table.inviteOwnWords([addAliceWords(4, "es")], "es");
    const bobTheme = addBobWords(4, "de");
    await expect(table.acceptOwnWords(challengeId, [bobTheme], "es")).rejects.toThrow("not in Spanish yet");
    await table.acceptOwnWords(challengeId, [bobTheme], "de");
  });

  it("never opens the other player's theme, before, during or after the duel", async () => {
    const [aliceTheme, bobTheme] = [addAliceWords(3, "es"), addBobWords(3, "es")];
    const canOpen = async (userId: Id<"users">, themeId: Id<"themes">) =>
      (await table.backend.run<object, Doc<"themes"> | null>(getTheme, userId, { themeId })) !== null;
    const expectOwnThemeOnly = async () => {
      expect(await canOpen(table.bob, aliceTheme)).toBe(false);
      expect(await canOpen(table.alice, bobTheme)).toBe(false);
      expect(await canOpen(table.bob, bobTheme)).toBe(true);
    };

    const challengeId = await table.inviteOwnWords([aliceTheme], "es");
    await expectOwnThemeOnly();
    await expect(table.acceptOwnWords(challengeId, [aliceTheme], "es")).rejects.toThrow("not accessible");
    const game = await table.acceptOwnWords(challengeId, [bobTheme], "es");
    await expectOwnThemeOnly();
    await playRounds(game);
    await expectOwnThemeOnly();
  });

  it("asks for a new challenge when the challenger's themes were deleted", async () => {
    const aliceTheme = addAliceWords(3, "es");
    const challengeId = await table.inviteOwnWords([aliceTheme], "es");
    const themes = table.backend.all("themes");
    themes.splice(themes.findIndex((theme) => theme._id === aliceTheme), 1);
    expect((await listInvites(table.bob))[0].isChallengerReady).toBe(false);
    await expect(table.acceptOwnWords(challengeId, [addBobWords(3, "es")], "es")).rejects.toThrow(
      "Ask them for a new challenge"
    );
  });
});
