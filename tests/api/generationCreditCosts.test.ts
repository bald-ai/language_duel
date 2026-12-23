import { describe, expect, it } from "vitest";
import { parseGenerateRequest } from "@/lib/generate/requestValidation";
import { getGenerateRequestCreditCost } from "@/app/api/generate/generationService";

describe("generation credit prices", () => {
  it.each([
    [{ type: "theme", language: "es" }, 10],
    [{ type: "sentence-theme", language: "es" }, 20],
    [{ type: "generate-more-words", language: "es", count: 10, existingWords: [] }, 6],
    [{ type: "generate-more-sentence-rounds", language: "es", roundCount: 10, existingTargetSentences: [] }, 12],
    [{ type: "add-sentence-round", language: "es", englishPrompt: "I eat", existingEnglishPrompts: [], existingTargetSentences: [] }, 3],
    [{ type: "field", language: "es", fieldType: "answer", currentWord: "cat", currentAnswer: "gato", currentWrongAnswers: ["perro", "pez", "ave", "oso", "vaca", "caballo"] }, 1],
    [{ type: "regenerate-for-word", language: "es", newWord: "cat" }, 3],
    [{ type: "add-word", language: "es", newWord: "cat", existingWords: [] }, 3],
  ])("charges the advertised cost for %j", (request, cost) => {
    const result = parseGenerateRequest({ themeName: "Animals", ...request });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(getGenerateRequestCreditCost(result.data)).toBe(cost);
  });
});
