import { describe, expect, it } from "vitest";
import {
  buildSentenceQuestionSnapshot,
} from "@/lib/sentenceGameplay/engine";
import {
  SENTENCE_DISTRACTOR_COUNT_BY_LEVEL,
  SENTENCE_WORD_MEANING_PLACEHOLDER,
} from "@/lib/themes/sentenceConstants";

describe("buildSentenceQuestionSnapshot", () => {
  it("produces a tile pool containing every correct word and every distractor", () => {
    const snapshot = buildSentenceQuestionSnapshot({
      language: "es",
      englishPrompt: "I want coffee",
      targetSentence: "Quiero cafe.",
      distractors: ["Tengo", "agua", "pan"],
      questionIndex: 0,
    });
    expect(snapshot.kind).toBe("sentence");
    expect(snapshot.englishPrompt).toBe("I want coffee");
    expect(snapshot.targetSentence).toBe("Quiero cafe.");
    // 2 correct + 3 distractors = 5 tiles, identical-text tiles allowed
    expect(snapshot.tilePool).toHaveLength(5);
    expect(snapshot.tileMeanings).toHaveLength(5);
    expect(snapshot.tilePool).toEqual(expect.arrayContaining(["Quiero", "cafe.", "Tengo", "agua", "pan"]));
  });

  it("is deterministic for the same sentence + questionIndex seed", () => {
    const a = buildSentenceQuestionSnapshot({
      language: "es",
      englishPrompt: "x",
      targetSentence: "uno dos tres",
      distractors: ["a", "b", "c"],
      questionIndex: 3,
    });
    const b = buildSentenceQuestionSnapshot({
      language: "es",
      englishPrompt: "x",
      targetSentence: "uno dos tres",
      distractors: ["a", "b", "c"],
      questionIndex: 3,
    });
    expect(b.tilePool).toEqual(a.tilePool);
  });

  it("attaches free-word meanings to the matching shuffled correct tiles only", () => {
    const snapshot = buildSentenceQuestionSnapshot({
      language: "es",
      englishPrompt: "I want coffee",
      targetSentence: "Quiero cafe.",
      wordMeanings: ["I want", "coffee"],
      freeWordPositions: [1],
      distractors: ["Tengo", "agua", "pan"],
      questionIndex: 0,
    });

    const cafeIndex = snapshot.tilePool.findIndex((tile) => tile === "cafe.");
    const quieroIndex = snapshot.tilePool.findIndex((tile) => tile === "Quiero");
    const distractorIndex = snapshot.tilePool.findIndex((tile) => tile === "Tengo");

    expect(snapshot.tileMeanings[cafeIndex]).toBe("coffee");
    expect(snapshot.tileMeanings[quieroIndex]).toBeNull();
    expect(snapshot.tileMeanings[distractorIndex]).toBeNull();
  });

  it("does not expose placeholder free-word meanings as tile hints", () => {
    const snapshot = buildSentenceQuestionSnapshot({
      language: "es",
      englishPrompt: "I want coffee",
      targetSentence: "Quiero cafe.",
      wordMeanings: ["I want", SENTENCE_WORD_MEANING_PLACEHOLDER],
      freeWordPositions: [1],
      distractors: ["Tengo", "agua", "pan"],
      questionIndex: 0,
    });

    const cafeIndex = snapshot.tilePool.findIndex((tile) => tile === "cafe.");

    expect(snapshot.tileMeanings[cafeIndex]).toBeNull();
  });
});

describe("buildSentenceQuestionSnapshot distractorCount (sentence difficulty)", () => {
  // 2 correct tokens ("Quiero", "cafe.") + 3 stored decoys.
  const baseArgs = {
    englishPrompt: "I want coffee",
    targetSentence: "Quiero cafe.",
    distractors: ["Tengo", "agua", "pan"],
    questionIndex: 0,
  };
  const correctTokenCount = 2;
  const countDistractors = (tilePool: string[]) =>
    tilePool.filter((tile) => baseArgs.distractors.includes(tile)).length;

  it("shows every stored decoy when distractorCount is omitted", () => {
    const snapshot = buildSentenceQuestionSnapshot(baseArgs);
    expect(snapshot.tilePool).toHaveLength(correctTokenCount + baseArgs.distractors.length);
    expect(countDistractors(snapshot.tilePool)).toBe(baseArgs.distractors.length);
  });

  it.each([
    ["easy", SENTENCE_DISTRACTOR_COUNT_BY_LEVEL.easy],
    ["medium", SENTENCE_DISTRACTOR_COUNT_BY_LEVEL.medium],
    ["hard", SENTENCE_DISTRACTOR_COUNT_BY_LEVEL.hard],
  ] as const)("shows %s → %i decoy(s): tokens + N tiles", (_level, distractorCount) => {
    const snapshot = buildSentenceQuestionSnapshot({ language: "es", ...baseArgs, distractorCount });
    expect(snapshot.tilePool).toHaveLength(correctTokenCount + distractorCount);
    expect(countDistractors(snapshot.tilePool)).toBe(distractorCount);
    // Every shown decoy comes from the stored set — no correct token leaks in.
    const shown = snapshot.tilePool.filter((tile) => baseArgs.distractors.includes(tile));
    expect(new Set(shown).size).toBe(shown.length);
  });

  it("always keeps every correct token regardless of how few decoys show", () => {
    const snapshot = buildSentenceQuestionSnapshot({ language: "es", ...baseArgs, distractorCount: 1 });
    expect(snapshot.tilePool).toEqual(expect.arrayContaining(["Quiero", "cafe."]));
  });

  it("clamps distractorCount above the stored count to what exists", () => {
    const snapshot = buildSentenceQuestionSnapshot({ language: "es", ...baseArgs, distractorCount: 99 });
    expect(snapshot.tilePool).toHaveLength(correctTokenCount + baseArgs.distractors.length);
  });

  it("is deterministic for the same seed + distractorCount", () => {
    const a = buildSentenceQuestionSnapshot({ language: "es", ...baseArgs, distractorCount: 2 });
    const b = buildSentenceQuestionSnapshot({ language: "es", ...baseArgs, distractorCount: 2 });
    expect(b.tilePool).toEqual(a.tilePool);
  });
});
