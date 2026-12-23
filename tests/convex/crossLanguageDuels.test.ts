import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tbtQuestionTimeout, tbtTap } from "@/convex/tbtDuel";
import {
  TBT_MIXED_QUESTION_TIMEOUT_SECONDS,
  TBT_QUESTION_TIMEOUT_SECONDS,
} from "@/lib/duelConstants";
import { answerDuel } from "@/convex/gameplay";
import type { ViewerSafeDuelQuestion } from "@/convex/helpers/viewerSafeDuel";
import type { DuelQuestionSnapshot } from "@/lib/answerShuffle";
import type { LearningLanguage } from "@/lib/languages";
import { expectNoOpenAnswers } from "./testUtils/duelSecrets";
import { DuelTable, ROLES, type DuelGame } from "./testUtils/duelTable";

const LANGUAGE_PAIRS: Array<[LearningLanguage, LearningLanguage]> = [
  ["es", "fr"],
  ["es", "de"],
  ["fr", "de"],
  ["de", "de"],
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T08:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

/** Play every round with both players answering correctly, checking each view on the way. */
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

/** What a player picks from: the word choices, or the sentence tiles. */
function getOptions(question: ViewerSafeDuelQuestion | DuelQuestionSnapshot | null): string[] {
  if (!question) throw new Error("No question on the relay table");
  return question.kind === "word" ? question.options : question.tilePool;
}

async function playRelay(game: DuelGame): Promise<void> {
  const rounds = game.stored.itemOrder.length;
  for (let round = 0; round < rounds; round++) {
    await expectNoOpenAnswers(game);
    const answerer = await game.relayPick();
    for (const role of ROLES) {
      const { relayServedQuestion } = await game.view(role);
      const position = game.stored.relayAssignedIndex;
      expect(getOptions(relayServedQuestion)).toEqual(getOptions(game.question(answerer, position)));
    }
    await expectNoOpenAnswers(game);
    await game.relayAnswerCorrectly(answerer);
    await expectNoOpenAnswers(game);
    if (game.stored.status === "active") await game.relayAdvance(answerer);
  }
}

describe.each(LANGUAGE_PAIRS)("a duel between a %s and a %s learner", (challenger, opponent) => {
  const languages = { challenger, opponent };

  describe.each(["word", "sentence"] as const)("on a %s theme", (contentType) => {
    function setup() {
      const table = new DuelTable();
      const themeId = contentType === "word" ? table.addWordTheme() : table.addSentenceTheme();
      return { table, themeId };
    }

    it.each(["pvp", "pve"] as const)("is played to the end in %s", async (duelMode) => {
      const { table, themeId } = setup();
      const game = await table.start([themeId], languages, duelMode, "medium");
      expect(game.stored.languages).toEqual(languages);

      await playRounds(game);

      expect(game.stored.status).toBe("completed");
      expect(game.stored.challengerScore).toBeGreaterThan(0);
      expect(game.stored.challengerScore).toBe(game.stored.opponentScore);
    });

    it("is played to the end in Relay, each player in their own language", async () => {
      const { table, themeId } = setup();
      const game = await table.start([themeId], languages, "relay");

      await playRelay(game);

      expect(game.stored.status).toBe("completed");
      expect(game.stored.challengerScore + game.stored.opponentScore).toBeGreaterThan(0);
    });
  });

  it("mixes word and sentence themes in one duel", async () => {
    const table = new DuelTable();
    const themeIds = [table.addWordTheme(), table.addSentenceTheme()];
    const game = await table.start(themeIds, languages, "pvp");
    expect(game.stored.itemOrder).toHaveLength(5);
    await playRounds(game);
    expect(game.stored.status).toBe("completed");
  });
});

describe("what a cross-language round shows", () => {
  it("asks both players the same item in their own language", async () => {
    const table = new DuelTable();
    const game = await table.start([table.addWordTheme()], { challenger: "es", opponent: "de" }, "pvp");
    const [alice, bob] = [await game.view("challenger"), await game.view("opponent")];

    expect(alice.viewerLanguage).toBe("es");
    expect(alice.partnerLanguage).toBe("de");
    expect(bob.viewerLanguage).toBe("de");
    expect(alice.sessionItems.map((item) => item.kind === "word" && item.word)).toEqual(
      bob.sessionItems.map((item) => item.kind === "word" && item.word)
    );
    const [aliceQuestion, bobQuestion] = [alice.duelQuestions[0], bob.duelQuestions[0]];
    if (aliceQuestion.kind !== "word" || bobQuestion.kind !== "word") throw new Error("Expected words");
    expect(aliceQuestion.points).toBe(bobQuestion.points);
    expect(aliceQuestion.options).toHaveLength(bobQuestion.options.length);
    expect(aliceQuestion.options.filter((option) => bobQuestion.options.includes(option))).toEqual([]);
  });

  it("shows how the partner says it once both have answered", async () => {
    const table = new DuelTable();
    const game = await table.start([table.addWordTheme()], { challenger: "es", opponent: "fr" }, "pvp");
    const itemIndex = game.stored.itemOrder[0];

    await game.answerCorrectly("challenger");
    expect((await game.view("challenger")).partnerAnswers?.[itemIndex]).toBeNull();

    await game.answerCorrectly("opponent");
    expect((await game.view("challenger")).partnerAnswers?.[itemIndex]).toBe(
      game.storedAnswer("opponent", 0)
    );
    expect((await game.view("opponent")).partnerAnswers?.[itemIndex]).toBe(
      game.storedAnswer("challenger", 0)
    );
  });

  it("has nothing to compare when both learn the same language", async () => {
    const table = new DuelTable();
    const game = await table.start([table.addWordTheme()], { challenger: "fr", opponent: "fr" }, "pvp");
    expect(Object.keys(game.stored.decks)).toEqual(["fr"]);
    expect((await game.view("challenger")).partnerAnswers).toBeNull();
  });

  it("scores each player against their own language", async () => {
    const table = new DuelTable();
    const game = await table.start([table.addWordTheme()], { challenger: "es", opponent: "fr" }, "pvp");
    const spanish = game.question("challenger");
    if (spanish.kind !== "word") throw new Error("Expected a word");

    await game.answerCorrectly("challenger");
    // The French learner picks a wrong French option.
    await game.answerWrong("opponent");
    expect(game.stored.challengerScore).toBe(spanish.points);
    expect(game.stored.opponentScore).toBe(0);
    expect((await game.view("challenger")).partnerLastAnswerCorrect).toBe(false);
    expect((await game.view("opponent")).partnerLastAnswerCorrect).toBe(true);
  });

  it("gives no points for the right answer in the partner's language", async () => {
    const table = new DuelTable();
    const game = await table.start([table.addWordTheme()], { challenger: "es", opponent: "fr" }, "pvp");
    const french = game.question("opponent");
    if (french.kind !== "word") throw new Error("Expected a word");
    await game.act("challenger", answerDuel, { selectedAnswer: french.correctOption, questionIndex: 0 });
    expect(game.stored.challengerScore).toBe(0);
  });
});

describe("a self-duel", () => {
  it.each(["es", "fr", "de"] as const)("is played to the end in %s", async (language) => {
    const table = new DuelTable();
    const game = await table.startSelfDuel([table.addWordTheme(), table.addSentenceTheme()], language);
    expect(game.stored.languages).toEqual({ challenger: language, opponent: language });

    for (let round = 0; round < 5; round++) await game.answerCorrectly("challenger");

    expect(game.stored.status).toBe("completed");
  });
});

describe("Tag Team", () => {
  async function playSentence(game: DuelGame, isMixed: boolean) {
    const position = game.stored.currentItemIndex;
    const turns: string[] = [];
    while (game.stored.status === "active" && game.stored.currentItemIndex === position) {
      const turn = game.stored.tbtTurn!;
      turns.push(turn);
      await game.tagTeamTap(isMixed ? turn : "challenger");
      await expectNoOpenAnswers(game);
    }
    return turns;
  }

  it("shares one board when both learn the same language", async () => {
    const table = new DuelTable();
    const game = await table.start([table.addSentenceTheme()], { challenger: "de", opponent: "de" }, "tbt");
    const words = game.storedAnswer("challenger", 0).split(" ").length;

    const turns = await playSentence(game, false);

    expect(turns).toHaveLength(words);
    expect(game.stored.sentenceProgress!.every((row) => row.role === "challenger")).toBe(true);
    expect(game.stored).toMatchObject({ challengerScore: 1, opponentScore: 1 });
    await playSentence(game, false);
    expect(game.stored.status).toBe("completed");
  });

  it("gives each learner their own board and banks the point when both are done", async () => {
    const table = new DuelTable();
    const game = await table.start([table.addSentenceTheme()], { challenger: "es", opponent: "fr" }, "tbt");
    const spanishWords = game.storedAnswer("challenger", 0).split(" ").length;
    const frenchWords = game.storedAnswer("opponent", 0).split(" ").length;
    expect(spanishWords).not.toBe(frenchWords);

    const turns = await playSentence(game, true);

    expect(turns.filter((turn) => turn === "challenger")).toHaveLength(spanishWords);
    expect(turns.filter((turn) => turn === "opponent")).toHaveLength(frenchWords);
    // They alternate until the shorter sentence is built.
    const shared = 2 * Math.min(spanishWords, frenchWords);
    turns.slice(1, shared).forEach((turn, index) => expect(turn).not.toBe(turns[index]));
    expect(new Set(turns.slice(shared)).size).toBe(1);
    expect(game.stored).toMatchObject({ challengerScore: 1, opponentScore: 1, currentItemIndex: 1 });

    await playSentence(game, true);
    expect(game.stored.status).toBe("completed");
    expect(game.stored).toMatchObject({ challengerScore: 2, opponentScore: 2 });
  });

  it("times out both boards together, after the longer clock, without a point", async () => {
    const table = new DuelTable();
    const game = await table.start([table.addSentenceTheme()], { challenger: "es", opponent: "fr" }, "tbt");
    await game.tagTeamTap("challenger");
    const giveUp = () => game.act("opponent", tbtQuestionTimeout, { questionIndex: 0 });

    vi.setSystemTime(Date.now() + TBT_QUESTION_TIMEOUT_SECONDS * 1000);
    await giveUp();
    expect(game.stored.currentItemIndex).toBe(0);

    vi.setSystemTime(game.stored.questionStartTime! + TBT_MIXED_QUESTION_TIMEOUT_SECONDS * 1000);
    await giveUp();
    expect(game.stored).toMatchObject({ currentItemIndex: 1, challengerScore: 0, opponentScore: 0 });
    await expectNoOpenAnswers(game);
  });

  it("keeps a wrong tile on the board of the player who tried it", async () => {
    const table = new DuelTable();
    const game = await table.start([table.addSentenceTheme()], { challenger: "es", opponent: "fr" }, "tbt");
    const wrongTile = game.solutionTiles("challenger")[1];
    await game.act("challenger", tbtTap, { tileIndex: wrongTile });
    expect((await game.view("challenger")).tbtLastWrongTileIndex).toBe(wrongTile);
    expect((await game.view("opponent")).tbtLastWrongTileIndex).toBeUndefined();
    expect(game.stored.tbtTurn).toBe("opponent");
  });
});
