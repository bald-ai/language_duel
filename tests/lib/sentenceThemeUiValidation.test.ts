import { describe, expect, it } from "vitest";
import { analyzeSentenceThemeIssues, getSentenceThemeSaveErrorMessage } from "@/lib/themes/themeUiValidation";
import type { SentenceRoundInput } from "@/lib/themes/sentenceTypes";

const round = (changes: Partial<SentenceRoundInput> = {}): SentenceRoundInput => ({
  englishPrompt: "I eat", targetSentence: "Yo como", distractors: ["bebo", "leo", "duermo"], ...changes,
});

describe("sentence editor repair projection", () => {
  it("allows valid rounds and explains an empty theme", () => {
    expect(analyzeSentenceThemeIssues([round()])).toEqual({ perRound: new Map(), hasAnyIssues: false, themeIssueMessage: null });
    expect(getSentenceThemeSaveErrorMessage([round()])).toBeNull();
    expect(getSentenceThemeSaveErrorMessage([])).toBe("Add at least one sentence before saving this theme.");
  });

  it.each([
    ["empty English", { englishPrompt: " " }, "englishHasIssue", "English prompt issue"],
    ["long English", { englishPrompt: "a".repeat(201) }, "englishHasIssue", "English prompt issue"],
    ["empty Spanish", { targetSentence: " " }, "targetSentenceHasIssue", "Spanish sentence missing"],
    ["short Spanish", { targetSentence: "Yo" }, "targetSentenceHasIssue", "Spanish sentence issue"],
    ["long Spanish", { targetSentence: "uno dos tres cuatro cinco seis siete ocho nueve" }, "targetSentenceHasIssue", "Spanish sentence issue"],
    ["punctuation", { targetSentence: "Yo, como" }, "targetSentenceHasIssue", "Spanish sentence issue"],
    ["long token", { targetSentence: `Yo ${"a".repeat(33)}` }, "targetSentenceHasIssue", "Spanish sentence issue"],
    ["unaligned meanings", { wordMeanings: ["I"] }, "targetSentenceHasIssue", "Word meanings must match the Spanish words"],
    ["invalid free position", { freeWordPositions: [2] }, "targetSentenceHasIssue", "Invalid free word position"],
  ] satisfies Array<[string, Partial<SentenceRoundInput>, string, string]>)("highlights %s on the affected round only", (_name, changes, field, message) => {
    const result = analyzeSentenceThemeIssues([round({ targetSentence: "Tu bebes" }), round(changes)]);
    expect(result.hasAnyIssues).toBe(true);
    expect(result.perRound.has(0)).toBe(false);
    expect(result.perRound.get(1)).toEqual({
      englishHasIssue: field === "englishHasIssue", targetSentenceHasIssue: field === "targetSentenceHasIssue",
      distractorHasIssue: new Set(), isDuplicate: false, issueMessage: message,
    });
    expect(result.themeIssueMessage).toMatch(/^Sentence 2:/);
    expect(getSentenceThemeSaveErrorMessage([round(changes)])).toMatch(/^Sentence 1:/);
  });

  it.each([
    [["", "leo", "duermo"], [0], "Distractor field issue"],
    [["bebo", "a".repeat(33), "duermo"], [1], "Distractor field issue"],
    [["bebo", "leo", "dos palabras"], [2], "Distractor field issue"],
    [["café", " CAFE ", "cafe"], [0, 1, 2], "Distractor issue"],
    [["YO", "leo", "COMO"], [0, 2], "Distractor issue"],
    [["bebo", "leo"], [0, 1], "Distractor field issue"],
    [[], [], "Distractor field issue"],
    [["bebo", "leo", "duermo", "corro"], [0, 1, 2, 3], "Distractor field issue"],
  ] as const)("highlights offending distractors in %j", (distractors, indices, message) => {
    const result = analyzeSentenceThemeIssues([round({ distractors: [...distractors] })]);
    expect(result.perRound.get(0)).toEqual({ englishHasIssue: false, targetSentenceHasIssue: false,
      distractorHasIssue: new Set(indices), isDuplicate: false, issueMessage: message });
    expect(result.hasAnyIssues).toBe(true);
  });

  it("marks all duplicate rounds while preserving each round's first field error", () => {
    const result = analyzeSentenceThemeIssues([
      round({ englishPrompt: "" }), round({ targetSentence: " YO  COMO " }), round({ targetSentence: "yo como" }),
    ]);
    expect(result.themeIssueMessage).toBe("Sentence 1: English prompt must be at least 1 character");
    expect([...result.perRound.values()].map(slot => [slot.isDuplicate, slot.targetSentenceHasIssue, slot.issueMessage])).toEqual([
      [true, true, "English prompt issue"], [true, true, "Duplicate sentence"], [true, true, "Duplicate sentence"],
    ]);
    expect(result.perRound.get(0)?.englishHasIssue).toBe(true);
    expect(result.perRound.get(1)?.englishHasIssue).toBe(false);
  });
});
