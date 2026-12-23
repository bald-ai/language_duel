import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tapSentenceTile } from "@/convex/gameplay";
import { acceptHint, eliminateOption, requestHint } from "@/convex/hints";
import { fireHint, fireSentenceHint } from "@/convex/hintPool";
import { expectNoOpenAnswers } from "./testUtils/duelSecrets";
import { DuelTable, ROLES, type DuelGame } from "./testUtils/duelTable";

const languages = { challenger: "es", opponent: "de" } as const;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T08:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

function wordQuestion(game: DuelGame, role: "challenger" | "opponent") {
  const question = game.question(role);
  if (question.kind !== "word") throw new Error("Expected a word");
  return question;
}

function sentenceQuestion(game: DuelGame, role: "challenger" | "opponent") {
  const question = game.question(role);
  if (question.kind !== "sentence") throw new Error("Expected a sentence");
  return question;
}

describe("a PvP hint between two languages", () => {
  async function askForHint() {
    const table = new DuelTable();
    const game = await table.start([table.addWordTheme()], languages, "pvp");
    await game.answerCorrectly("challenger");
    await game.act("opponent", requestHint);
    await game.act("challenger", acceptHint);
    return game;
  }

  it("shows the giver the partner's options, in the partner's language", async () => {
    const game = await askForHint();
    const { options, correctOption } = wordQuestion(game, "opponent");
    expect((await game.view("challenger")).hintRequesterQuestion).toEqual({ options, correctOption });
    expect((await game.view("opponent")).hintRequesterQuestion).toBeNull();
    await expectNoOpenAnswers(game);
  });

  it("removes options from the requester's board only", async () => {
    const game = await askForHint();
    const { options, correctOption } = wordQuestion(game, "opponent");
    const [wrong] = options.filter((option) => option !== correctOption);

    await game.act("challenger", eliminateOption, { option: wrong });

    expect((await game.view("opponent")).eliminatedOptions).toEqual([wrong]);
    expect(Object.keys(game.stored.currentQuestionHintEffects!)).toEqual(["de"]);
  });

  it("refuses the right option and options from the giver's own language", async () => {
    const game = await askForHint();
    await expect(
      game.act("challenger", eliminateOption, { option: wordQuestion(game, "opponent").correctOption })
    ).rejects.toThrow("Cannot eliminate the correct answer");
    await expect(
      game.act("challenger", eliminateOption, { option: wordQuestion(game, "challenger").options[0] })
    ).rejects.toThrow("Invalid option");
  });

  it("does not send the options separately when both learn the same language", async () => {
    const table = new DuelTable();
    const game = await table.start([table.addWordTheme()], { challenger: "fr", opponent: "fr" }, "pvp");
    await game.answerCorrectly("challenger");
    await game.act("opponent", requestHint);
    await game.act("challenger", acceptHint);
    expect((await game.view("challenger")).hintRequesterQuestion).toBeNull();
  });

  it("clears the hint for the next round", async () => {
    const game = await askForHint();
    const { options, correctOption } = wordQuestion(game, "opponent");
    for (const option of options.filter((entry) => entry !== correctOption).slice(0, 2)) {
      await game.act("challenger", eliminateOption, { option });
    }
    await game.answerCorrectly("opponent");
    for (const role of ROLES) {
      const view = await game.view(role);
      expect(view.eliminatedOptions).toBeUndefined();
      expect(view.hintRequesterQuestion).toBeNull();
    }
  });
});

describe("the shared PvE hint pool between two languages", () => {
  it("spends one hint and helps each player on their own options", async () => {
    const table = new DuelTable();
    const game = await table.start([table.addWordTheme()], languages, "pve");
    await game.act("challenger", fireHint, { hintType: "fifty_fifty" });

    for (const role of ROLES) {
      const { options, correctOption } = wordQuestion(game, role);
      const { eliminatedOptions = [], hintPoolUsed } = await game.view(role);
      expect(eliminatedOptions).toHaveLength(Math.floor(options.length / 2));
      expect(options).toEqual(expect.arrayContaining(eliminatedOptions));
      expect(eliminatedOptions).not.toContain(correctOption);
      expect(hintPoolUsed).toEqual(["fifty_fifty"]);
    }
    await expect(game.act("opponent", fireHint, { hintType: "anagram" })).rejects.toThrow(
      "Only one hint can be used per question"
    );
  });

  it("scrambles each player's own answer in an anagram", async () => {
    const table = new DuelTable();
    const game = await table.start([table.addWordTheme()], languages, "pve");
    await game.act("opponent", fireHint, { hintType: "anagram" });

    const sorted = (text: string) => [...text.toLowerCase()].filter((char) => char !== " ").sort();
    for (const role of ROLES) {
      const { currentQuestionHintReveal: reveal } = await game.view(role);
      if (reveal?.kind !== "anagram") throw new Error("Expected an anagram");
      expect(sorted(reveal.value)).toEqual(sorted(wordQuestion(game, role).correctOption));
    }
  });

  it("greys out each player's own extra tiles and gives both the same extra time", async () => {
    const table = new DuelTable();
    const game = await table.start([table.addSentenceTheme()], languages, "pve");
    await game.act("challenger", fireSentenceHint, { hintType: "remove_distractor" });

    const bonuses = new Set<number | undefined>();
    for (const role of ROLES) {
      const view = await game.view(role);
      const { tilePool } = sentenceQuestion(game, role);
      const solution = game.solutionTiles(role);
      const extraTiles = tilePool.map((_, index) => index).filter((index) => !solution.includes(index));
      expect([...(view.currentQuestionEliminatedTileIndices ?? [])].sort()).toEqual(extraTiles.sort());
      bonuses.add(view.currentQuestionTimerBonusSeconds);
    }
    expect(bonuses.size).toBe(1);
  });

  it("keeps one player's placed tiles out of the partner's view", async () => {
    const table = new DuelTable();
    const game = await table.start([table.addSentenceTheme()], languages, "pve");
    await game.act("opponent", tapSentenceTile, {
      questionIndex: 0,
      tileIndex: game.solutionTiles("opponent")[0],
    });
    expect((await game.view("challenger")).sentenceProgress).toEqual([]);
    expect((await game.view("opponent")).sentenceProgress).toHaveLength(1);
    await expectNoOpenAnswers(game);
  });
});
