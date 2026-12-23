import { describe, expect, it } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import { getSessionItems, summarizeSessionItems } from "@/convex/helpers/sessionItems";
import type { SessionWordItem } from "@/lib/sessionItems";

const themeId = (id: string) => id as Id<"themes">;

const sampleWords: SessionWordItem[] = [
  { kind: "word" as const, word: "cat", answer: "gato", wrongAnswers: ["perro"], themeId: themeId("t1"), themeName: "Animals" },
  { kind: "word" as const, word: "bread", answer: "pan", wrongAnswers: ["agua"], themeId: themeId("t2"), themeName: "Food" },
  { kind: "word" as const, word: "dog", answer: "perro", wrongAnswers: ["gato"], themeId: themeId("t1"), themeName: "Animals" },
];

describe("getSessionItems", () => {
  it("returns sessionItems when present", () => {
    const result = getSessionItems({ sessionItems: sampleWords });
    expect(result).toEqual(sampleWords);
  });

  it("throws when sessionItems is empty", () => {
    expect(() => getSessionItems({ sessionItems: [] })).toThrow(
      "Session is missing content"
    );
  });

  it("throws when sessionItems is undefined", () => {
    expect(() =>
      getSessionItems({ sessionItems: undefined } as never)
    ).toThrow("Session is missing content");
  });
});

it("summarizes a session by its distinct themes, however many words each has", () => {
  expect(summarizeSessionItems(sampleWords.filter((word) => word.themeName === "Animals"))).toBe("Animals");
  expect(summarizeSessionItems(sampleWords)).toBe("2 themes");
});
