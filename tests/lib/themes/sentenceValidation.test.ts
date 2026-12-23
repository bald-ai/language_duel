import { describe, expect, it } from "vitest";
import {
  collectSentenceRoundIssues,
  formatSentenceRoundIssue,
  normalizeSentenceFreeWordPositions,
  normalizeSentenceRounds,
  normalizeSentenceWordMeanings,
  tokenizeTargetSentence,
  toggleSentenceFreeWordPosition,
  validateGeneratedSentenceRoundsAgainstExisting,
} from "@/lib/themes/sentenceValidation";

describe("tokenizeTargetSentence", () => {
  it("splits on whitespace and keeps punctuation attached to its host word", () => {
    expect(tokenizeTargetSentence("Donde esta el bano?")).toEqual([
      "Donde",
      "esta",
      "el",
      "bano?",
    ]);
  });

  it("collapses repeated whitespace and trims", () => {
    expect(tokenizeTargetSentence("  Quiero  cafe.  ")).toEqual(["Quiero", "cafe."]);
  });

  it("keeps elided French words whole and never makes a tile of a sentence mark", () => {
    expect(tokenizeTargetSentence("Qu’est-ce que tu veux\u00a0?")).toEqual([
      "Qu'est-ce",
      "que",
      "tu",
      "veux?",
    ]);
    expect(tokenizeTargetSentence("J'ai soif !")).toEqual(["J'ai", "soif!"]);
    expect(tokenizeTargetSentence("Elle dit\u202f: «\u00a0Bonjour\u00a0!\u00a0»")).toEqual([
      "Elle",
      "dit:",
      "«Bonjour!»",
    ]);
    expect(tokenizeTargetSentence("Je lis l'« Avare »")).toEqual(["Je", "lis", "l'«Avare»"]);
  });

  it("leaves the word after a German quote on its own tile", () => {
    expect(tokenizeTargetSentence("Er sagt »Hallo« und geht.")).toEqual([
      "Er",
      "sagt",
      "»Hallo«",
      "und",
      "geht.",
    ]);
  });

  it("gives a German separable prefix its own tile", () => {
    expect(tokenizeTargetSentence("Ich stehe früh auf.")).toEqual(["Ich", "stehe", "früh", "auf."]);
  });

  it("returns empty array on empty input", () => {
    expect(tokenizeTargetSentence("")).toEqual([]);
    expect(tokenizeTargetSentence("   ")).toEqual([]);
  });
});

describe("collectSentenceRoundIssues", () => {
  const valid = {
    englishPrompt: "I want coffee",
    targetSentence: "Quiero cafe.",
    distractors: ["Tengo", "agua", "pan"],
  };

  it("returns no issues for a clean round", () => {
    expect(collectSentenceRoundIssues([valid])).toEqual([]);
  });

  it("flags empty english prompt", () => {
    expect(
      collectSentenceRoundIssues([{ ...valid, englishPrompt: "" }])
    ).toContainEqual({ type: "english_empty", roundIndex: 0 });
  });

  it("flags too-few-tokens spanish sentence (under min)", () => {
    expect(
      collectSentenceRoundIssues([
        { ...valid, targetSentence: "Hola" },
      ])
    ).toContainEqual({ type: "target_too_few_tokens", roundIndex: 0, tokenCount: 1 });
  });

  it("flags too-many-tokens spanish sentence (over max)", () => {
    expect(
      collectSentenceRoundIssues([
        { ...valid, targetSentence: "uno dos tres cuatro cinco seis siete ocho nueve" },
      ])
    ).toContainEqual({ type: "target_too_many_tokens", roundIndex: 0, tokenCount: 9 });
  });

  it("flags forbidden punctuation in the spanish sentence", () => {
    expect(
      collectSentenceRoundIssues([
        { ...valid, targetSentence: "Quiero, cafe" },
      ])
    ).toContainEqual({
      type: "target_forbidden_punctuation",
      roundIndex: 0,
      character: ",",
    });
  });

  it("flags distractors that have spaces", () => {
    expect(
      collectSentenceRoundIssues([
        { ...valid, distractors: ["dos palabras", "ok", "ok2"] },
      ])
    ).toContainEqual({
      type: "distractor_has_space",
      roundIndex: 0,
      distractorIndex: 0,
    });
  });

  it("flags distractors that duplicate after normalization", () => {
    expect(
      collectSentenceRoundIssues([
        { ...valid, distractors: ["Tengo", "tengo", "agua"] },
      ])
    ).toContainEqual({
      type: "distractor_duplicate",
      roundIndex: 0,
      firstDistractorIndex: 0,
      secondDistractorIndex: 1,
      firstValue: "Tengo",
      secondValue: "tengo",
    });
  });

  it("flags distractors that match a correct word after normalization", () => {
    expect(
      collectSentenceRoundIssues([
        { ...valid, distractors: ["QUIERO", "agua", "pan"] },
      ])
    ).toContainEqual(
      expect.objectContaining({
        type: "distractor_matches_correct",
        roundIndex: 0,
        distractorIndex: 0,
        distractor: "QUIERO",
      })
    );
  });

  it("flags distractor count mismatches", () => {
    expect(
      collectSentenceRoundIssues([
        { ...valid, distractors: ["only", "two"] },
      ])
    ).toContainEqual({ type: "distractor_count", roundIndex: 0, actualCount: 2 });
  });

  it("flags duplicate rounds across the theme", () => {
    const issues = collectSentenceRoundIssues([
      valid,
      { ...valid },
    ]);
    expect(issues).toContainEqual(
      expect.objectContaining({
        type: "duplicate_round",
        firstRoundIndex: 0,
        secondRoundIndex: 1,
      })
    );
  });

  it("flags duplicates that differ only in case", () => {
    const issues = collectSentenceRoundIssues([
      { englishPrompt: "Hi", targetSentence: "Hola amigo", distractors: ["a", "b", "c"] },
      { englishPrompt: "Hi", targetSentence: "HOLA AMIGO", distractors: ["a", "b", "c"] },
    ]);
    expect(issues).toContainEqual(
      expect.objectContaining({ type: "duplicate_round", firstRoundIndex: 0, secondRoundIndex: 1 })
    );
  });

  it("flags duplicates that differ only in accents", () => {
    const issues = collectSentenceRoundIssues([
      { englishPrompt: "I want coffee", targetSentence: "Quiero café", distractors: ["a", "b", "c"] },
      { englishPrompt: "I want coffee", targetSentence: "Quiero cafe", distractors: ["a", "b", "c"] },
    ]);
    expect(issues).toContainEqual(
      expect.objectContaining({ type: "duplicate_round", firstRoundIndex: 0, secondRoundIndex: 1 })
    );
  });

  it("flags duplicates that differ only in collapsed whitespace", () => {
    const issues = collectSentenceRoundIssues([
      { englishPrompt: "Hi", targetSentence: "Hola  amigo", distractors: ["a", "b", "c"] },
      { englishPrompt: "Hi", targetSentence: "Hola amigo  ", distractors: ["a", "b", "c"] },
    ]);
    expect(issues).toContainEqual(
      expect.objectContaining({ type: "duplicate_round", firstRoundIndex: 0, secondRoundIndex: 1 })
    );
  });

  it("allows the correct sentence to repeat a word inside itself", () => {
    expect(
      collectSentenceRoundIssues([
        {
          englishPrompt: "Yes yes",
          targetSentence: "si si",
          distractors: ["no", "tal", "vez"],
        },
      ])
    ).toEqual([]);
  });

  it("requires generated word meanings when requested", () => {
    expect(collectSentenceRoundIssues([valid], { requireWordMeanings: true })).toContainEqual({
      type: "word_meanings_missing",
      roundIndex: 0,
    });
  });

  it("flags word meanings that do not align to the Spanish tokens", () => {
    expect(
      collectSentenceRoundIssues([
        { ...valid, wordMeanings: ["want"] },
      ])
    ).toContainEqual({
      type: "word_meanings_count",
      roundIndex: 0,
      expectedCount: 2,
      actualCount: 1,
    });
  });

  it("flags invalid free word positions", () => {
    expect(
      collectSentenceRoundIssues([
        { ...valid, freeWordPositions: [99] },
      ])
    ).toContainEqual({
      type: "free_word_position_invalid",
      roundIndex: 0,
      positionIndex: 0,
      position: 99,
      tokenCount: 2,
    });
  });
});

describe("free word normalization", () => {
  it("fills missing or blank meanings with the placeholder sentinel", () => {
    expect(normalizeSentenceWordMeanings("Yo como pan", ["I", "", "bread"])).toEqual([
      "I",
      "placeholder",
      "bread",
    ]);
    expect(normalizeSentenceWordMeanings("Yo como pan", undefined)).toEqual([
      "placeholder",
      "placeholder",
      "placeholder",
    ]);
  });

  it("sorts, dedupes, and expands repeated free words as a group", () => {
    expect(normalizeSentenceFreeWordPositions("que quiero que", [2, 2])).toEqual([
      0,
      2,
    ]);
  });

  it("toggles repeated matching tokens together", () => {
    const freed = toggleSentenceFreeWordPosition("que quiero que", [], 0);
    expect(freed).toEqual([0, 2]);
    expect(toggleSentenceFreeWordPosition("que quiero que", freed, 2)).toEqual([]);
  });
});

describe("normalizeSentenceRounds", () => {
  it("returns trimmed source rounds when valid", () => {
    const out = normalizeSentenceRounds([
      {
        englishPrompt: "  I want coffee  ",
        targetSentence: "  Quiero   cafe.  ",
        wordMeanings: ["I want", "coffee"],
        freeWordPositions: [1],
        distractors: [" Tengo ", "agua", "pan "],
      },
    ]);
    expect(out).toEqual([
      {
        englishPrompt: "I want coffee",
        targetSentence: "Quiero cafe.",
        wordMeanings: ["I want", "coffee"],
        freeWordPositions: [1],
        distractors: ["Tengo", "agua", "pan"],
      },
    ]);
  });

  it("throws on validation issues with a readable summary", () => {
    expect(() =>
      normalizeSentenceRounds([
        {
          englishPrompt: "",
          targetSentence: "Hola",
          distractors: ["one"],
        },
      ])
    ).toThrow();
  });

  it("rejects empty round lists", () => {
    expect(() => normalizeSentenceRounds([])).toThrow(/1-30/);
  });
});

describe("formatSentenceRoundIssue", () => {
  it("formats each issue with a 1-indexed round label", () => {
    const lines = collectSentenceRoundIssues([
      {
        englishPrompt: "",
        targetSentence: "Quiero cafe.",
        distractors: ["Tengo", "agua", "pan"],
      },
    ]).map(formatSentenceRoundIssue);
    expect(lines[0]).toMatch(/^Sentence 1:/);
  });
});

describe("validateGeneratedSentenceRoundsAgainstExisting", () => {
  it("returns one issue per generated round that duplicates an existing kept sentence", () => {
    const existing = [
      {
        englishPrompt: "I want coffee",
        targetSentence: "Quiero cafe.",
        distractors: ["a", "b", "c"],
      },
    ];
    const generated = [
      {
        englishPrompt: "I want coffee again",
        targetSentence: "QUIERO CAFE.",
        distractors: ["d", "e", "f"],
      },
    ];
    const issues = validateGeneratedSentenceRoundsAgainstExisting(generated, existing);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatch(/duplicates an existing sentence/i);
  });

  it("returns no issues when sentences are distinct", () => {
    expect(
      validateGeneratedSentenceRoundsAgainstExisting(
        [
          { englishPrompt: "x", targetSentence: "Hola amigo", distractors: ["a", "b", "c"] },
        ],
        [
          { englishPrompt: "y", targetSentence: "Adios amigo", distractors: ["d", "e", "f"] },
        ]
      )
    ).toEqual([]);
  });
});
