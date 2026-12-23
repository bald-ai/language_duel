import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addSentenceRound,
  addWord,
  generateMoreWords,
  generateTheme,
  regenerateForWord,
} from "@/lib/themes/api";

const fetchMock = vi.fn();
const dog = {
  word: "dog",
  answer: "el perro",
  wrongAnswers: ["la casa", "el gato", "la mesa", "el libro", "la flor", "el arbol"],
};
const sentenceRound = {
  englishPrompt: "The cat sleeps",
  spanishSentence: "El gato duerme",
  wordMeanings: ["the", "cat", "sleeps"],
  freeWordPositions: [],
  distractors: ["come", "corre", "salta"],
};
const themeRequest = { themeName: "animals", wordType: "nouns", wordCount: 7 } as const;
const moreWordsRequest = { themeName: "animals", wordType: "nouns", count: 3, existingWords: ["cat"] } as const;
const newWordRequest = { themeName: "animals", wordType: "nouns", newWord: "dog" } as const;
const sentenceRequest = {
  themeName: "animals",
  englishPrompt: "The cat sleeps",
  existingEnglishPrompts: ["The dog runs"],
  existingSpanishSentences: ["El perro corre"],
};
const moreWords = () => generateMoreWords({ ...moreWordsRequest, existingWords: [...moreWordsRequest.existingWords] });

function respond(body: unknown, status = 200) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("theme generation requests", () => {
  it.each([
    ["theme", () => generateTheme(themeRequest), themeRequest, [dog]],
    ["generate-more-words", moreWords, moreWordsRequest, [dog]],
    ["add-word", () => addWord({ ...newWordRequest, existingWords: ["cat"] }), newWordRequest, dog],
    ["add-sentence-round", () => addSentenceRound(sentenceRequest), sentenceRequest, sentenceRound],
  ] as const)("sends a %s request and returns its content", async (type, send, sentFields, data) => {
    respond({ success: true, data });

    expect(await send()).toEqual({ success: true, data });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/generate");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toMatchObject({ type, ...sentFields });
  });

  it.each([
    ["theme", () => generateTheme(themeRequest), { word: "dog" }, "Generation failed. Please try again."],
    [
      "regenerate-for-word",
      () => regenerateForWord(newWordRequest),
      { answer: "el perro", wrongAnswers: "not-an-array" },
      "Regeneration failed. Please try again.",
    ],
  ] as const)("rejects malformed %s content", async (_type, send, data, error) => {
    respond({ success: true, data });
    expect(await send()).toEqual({ success: false, error });
  });

  it("explains an error response with the server's own text", async () => {
    respond({ error: "Rate limit reached" }, 429);
    expect(await moreWords()).toEqual({ success: false, error: "Rate limit reached" });
  });

  it("falls back to a plain message when the server is unreachable", async () => {
    fetchMock.mockRejectedValue(new Error("Failed to fetch"));
    expect(await moreWords()).toEqual({ success: false, error: "Failed to generate words. Please try again." });
  });
});
