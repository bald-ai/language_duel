/**
 * Coverage for `buildFrozenData`, the pure reconstruction of the reveal-phase
 * snapshot. The phase machine (`useDuelPhaseState`) decides *when* to freeze;
 * this asserts *what* the frozen card contains for a given previous position,
 * including the `itemOrder` indirection and the viewer-reveal gating.
 */

import { describe, expect, it } from "vitest";
import type { ViewerSafeDuel } from "@/convex/helpers/viewerSafeDuel";
import { NONE_OF_ABOVE } from "@/lib/answerShuffle";
import { buildFrozenData } from "@/app/duel/[duelId]/hooks/duelViewModelHelpers";

function makeDuel(args: {
  itemOrder: number[];
  sessionItems: Array<Record<string, unknown>>;
  duelQuestions: Array<Record<string, unknown>>;
}): ViewerSafeDuel {
  return {
    itemOrder: args.itemOrder,
    sessionItems: args.sessionItems,
    duelQuestions: args.duelQuestions,
    partnerAnswers: null,
  } as unknown as ViewerSafeDuel;
}

const cat = { kind: "word", word: "cat", answer: "gato", wrongAnswers: ["perro", "pez", "ave"] };
const dog = { kind: "word", word: "dog", answer: "perro", wrongAnswers: ["gato", "pez", "ave"] };

const revealedCatQuestion = {
  kind: "word",
  options: ["gato", "perro", "pez", "ave"],
  correctOption: "gato",
  answerRevealedToViewer: true,
  difficulty: "easy",
  points: 1,
};

describe("buildFrozenData", () => {
  it("builds the frozen snapshot for a revealed word position", () => {
    const duel = makeDuel({
      itemOrder: [0, 1],
      sessionItems: [cat, dog],
      duelQuestions: [revealedCatQuestion, revealedCatQuestion],
    });

    expect(
      buildFrozenData({ duel, prevIndex: 0, lockedAnswer: "gato", theirLastAnswer: "perro", theirName: "Partner" })
    ).toEqual({
      word: "cat",
      correctAnswer: "gato",
      shuffledAnswers: ["gato", "perro", "pez", "ave"],
      selectedAnswer: "gato",
      opponentAnswer: "perro",
      itemIndex: 0,
      hasNoneOption: false,
      difficulty: { level: "easy", points: 1 },
      partnerAnswer: null,
    });
  });

  it.each([
    ["l'eau", "l'eau"],
    [NONE_OF_ABOVE, "l'eau (f)"],
  ])("shows a noun with a gender note when %s wins", (correctOption, correctAnswer) => {
    const water = { kind: "word", word: "water", answer: "l'eau (f)", wrongAnswers: ["le lait"] };
    const question = { ...revealedCatQuestion, options: ["le lait", correctOption], correctOption };
    const duel = makeDuel({ itemOrder: [0], sessionItems: [water], duelQuestions: [question] });
    expect(
      buildFrozenData({ duel, prevIndex: 0, lockedAnswer: correctOption, theirLastAnswer: null, theirName: "Partner" })
        .correctAnswer
    ).toBe(correctAnswer);
  });

  it("maps position to the session word through itemOrder, not directly", () => {
    // Position 0 resolves to sessionItems[1] via itemOrder.
    const duel = makeDuel({
      itemOrder: [1, 0],
      sessionItems: [cat, dog],
      duelQuestions: [revealedCatQuestion, revealedCatQuestion],
    });

    expect(buildFrozenData({ duel, prevIndex: 0, lockedAnswer: null, theirLastAnswer: null, theirName: "Partner" }).word).toBe(
      "dog"
    );
  });

  it("hides the correct answer until the viewer reveal flag is set", () => {
    const duel = makeDuel({
      itemOrder: [0],
      sessionItems: [cat],
      duelQuestions: [{ ...revealedCatQuestion, answerRevealedToViewer: false }],
    });

    expect(
      buildFrozenData({ duel, prevIndex: 0, lockedAnswer: null, theirLastAnswer: null, theirName: "Partner" }).correctAnswer
    ).toBeNull();
  });

  it("normalizes empty locked/opponent answers to null and flags none-of-above", () => {
    const duel = makeDuel({
      itemOrder: [0],
      sessionItems: [cat],
      duelQuestions: [{ ...revealedCatQuestion, correctOption: NONE_OF_ABOVE }],
    });

    const frozen = buildFrozenData({
      duel,
      prevIndex: 0,
      lockedAnswer: null,
      theirLastAnswer: undefined,
      theirName: "Partner",
    });
    expect(frozen.selectedAnswer).toBeNull();
    expect(frozen.opponentAnswer).toBeNull();
    expect(frozen.hasNoneOption).toBe(true);
  });

  it("reports an unknown none-of-above state when the correct option is absent", () => {
    const duel = makeDuel({
      itemOrder: [0],
      sessionItems: [cat],
      duelQuestions: [{ kind: "word", options: ["a", "b", "c", "d"], difficulty: "hard", points: 3 }],
    });

    expect(
      buildFrozenData({ duel, prevIndex: 0, lockedAnswer: null, theirLastAnswer: null, theirName: "Partner" }).hasNoneOption
    ).toBeNull();
  });

  it("rejects a round whose session item is missing", () => {
    const duel = makeDuel({
      itemOrder: [5], // points past the end of sessionItems
      sessionItems: [cat],
      duelQuestions: [revealedCatQuestion],
    });

    expect(
      () => buildFrozenData({ duel, prevIndex: 0, lockedAnswer: null, theirLastAnswer: null, theirName: "Partner" })
    ).toThrow("Frozen round is missing its session item");
  });

  it("throws when the previous position is a sentence question", () => {
    const duel = makeDuel({
      itemOrder: [0],
      sessionItems: [cat],
      duelQuestions: [
        {
          kind: "sentence",
          englishPrompt: "Hi",
          targetSentence: "Hola",
          tilePool: ["Hola"],
          tileMeanings: [null],
        },
      ],
    });

    expect(() =>
      buildFrozenData({ duel, prevIndex: 0, lockedAnswer: null, theirLastAnswer: null, theirName: "Partner" })
    ).toThrow(/sentence question/i);
  });
});
