import { describe, expect, it } from "vitest";
import {
  countThemeRounds,
  describeSharedRounds,
  formatRoundCounts,
  getSharedRounds,
} from "@/lib/duel/ownWords";

const words = (count: number) => ({ words: count, sentences: 0 });
const sentences = (count: number) => ({ words: 0, sentences: count });

describe("rounds two players can share", () => {
  it("adds up the picked themes per kind", () => {
    expect(
      countThemeRounds([
        { contentType: "word", itemCount: 5 },
        { contentType: "sentence", itemCount: 3 },
        { contentType: "word", itemCount: 4 },
      ])
    ).toEqual({ words: 9, sentences: 3 });
  });

  it("plays as many of each kind as the player with fewer of them brings", () => {
    expect(getSharedRounds({ words: 8, sentences: 2 }, { words: 5, sentences: 3 })).toEqual({
      words: 5,
      sentences: 2,
    });
    expect(getSharedRounds(words(8), sentences(3))).toEqual({ words: 0, sentences: 0 });
  });

  it.each([
    [words(1), "1 word"],
    [sentences(2), "2 sentences"],
    [{ words: 5, sentences: 1 }, "5 words and 1 sentence"],
  ])("writes %o as %s", (counts, text) => {
    expect(formatRoundCounts(counts)).toBe(text);
  });
});

describe("describeSharedRounds", () => {
  it.each([
    ["nothing picked yet", words(0), words(8), false, "Alice brings 8 words. What do you bring?"],
    [
      "only sentences against only words",
      sentences(3),
      words(8),
      false,
      "Alice only brings words, so pick a word theme to play together.",
    ],
    ["the same number", words(5), words(5), true, "5 rounds each."],
    ["a single round", words(1), words(1), true, "1 round each."],
    [
      "more than the friend",
      words(9),
      words(4),
      true,
      "4 rounds each. You bring more, so a random 4 of yours are used.",
    ],
    [
      "fewer than the friend",
      words(4),
      words(8),
      true,
      "4 rounds each. Alice brings more, so a random 4 of theirs are used.",
    ],
    [
      "sentences the friend can't answer",
      { words: 8, sentences: 3 },
      words(8),
      true,
      "8 rounds each. Alice brings no sentences, so yours are left out.",
    ],
    [
      "sentences only the friend brings",
      words(5),
      { words: 8, sentences: 2 },
      true,
      "5 rounds each. You bring no sentences, so theirs are left out.",
    ],
    [
      "more words but fewer sentences",
      { words: 8, sentences: 2 },
      { words: 5, sentences: 3 },
      true,
      "7 rounds each. Some of yours and some of theirs are left out to keep it even.",
    ],
  ])("explains %s", (_case, mine, theirs, canPlay, text) => {
    expect(describeSharedRounds(mine, theirs, "Alice")).toEqual({ canPlay, text });
  });
});
