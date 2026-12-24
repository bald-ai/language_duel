import { describe, expect, it } from "vitest";
import {
  validateGeneratedAnswer,
  validateGeneratedTheme,
  validateGeneratedWrongAnswer,
  validateItemsMatchReferences,
} from "@/lib/generate/semanticValidation";
import type { LearningLanguage } from "@/lib/languages";
import type { WordType } from "@/lib/themes/wordTypes";

function answerIssues(answer: string, wordType: WordType, language: LearningLanguage): string[] {
  return validateGeneratedAnswer("thing", answer, [], wordType, language);
}

function wrongAnswerIssues(
  wrongAnswer: string,
  wordType: WordType,
  language: LearningLanguage
): string[] {
  return validateGeneratedWrongAnswer("thing", "x", ["", ""], 0, wrongAnswer, wordType, language);
}

describe("French words", () => {
  it.each(["le livre", "la maison", "les vacances", "l'arbre (m)", "l'école (f)", "l’eau (f)"])(
    "accepts the noun %s",
    (noun) => {
      expect(answerIssues(noun, "nouns", "fr")).toEqual([]);
    }
  );

  it("asks for the gender that an elided article hides", () => {
    expect(answerIssues("l'arbre", "nouns", "fr").join()).toContain('must end with "(m)" or "(f)"');
  });

  it("refuses a gender note where the article already shows it", () => {
    expect(answerIssues("le livre (m)", "nouns", "fr").join()).toContain("must not include a marker");
  });

  it("refuses a gender note on a wrong answer, where it would stand out", () => {
    expect(wrongAnswerIssues("l'arbre", "nouns", "fr")).toEqual([]);
    expect(wrongAnswerIssues("l'arbre (m)", "nouns", "fr").join()).toContain(
      "must not include a marker"
    );
  });

  it("requires a definite article, and does not take the adverb là for one", () => {
    expect(answerIssues("livre", "nouns", "fr").join()).toContain("definite article (le/la/l'/les)");
    expect(answerIssues("un livre", "nouns", "fr")).toHaveLength(1);
    expect(answerIssues("là haut", "adverbs", "fr")).toEqual([]);
  });

  it("accepts every infinitive ending, reflexive and irregular verbs included", () => {
    for (const verb of ["parler", "finir", "prendre(Irr)", "voir(Irr)", "s'habiller", "se lever"]) {
      expect(answerIssues(verb, "verbs", "fr")).toEqual([]);
    }
    expect(answerIssues("parlons", "verbs", "fr").join()).toContain("a French infinitive");
  });

  it("does not mistake a masculine singular in -s or -x for a plural", () => {
    for (const adjective of ["gris", "heureux", "gros"]) {
      expect(answerIssues(adjective, "adjectives", "fr")).toEqual([]);
    }
  });
});

describe("German words", () => {
  it("accepts every nominative article with a capitalized noun", () => {
    for (const noun of ["der Tisch", "die Straße", "das Mädchen", "die Eltern"]) {
      expect(answerIssues(noun, "nouns", "de")).toEqual([]);
      expect(wrongAnswerIssues(noun, "nouns", "de")).toEqual([]);
    }
  });

  it("refuses a lowercase noun, another case and a missing article", () => {
    expect(answerIssues("der tisch", "nouns", "de").join()).toContain("must capitalize the noun");
    expect(answerIssues("den Tisch", "nouns", "de").join()).toContain("definite article (der/die/das)");
    expect(answerIssues("Tisch", "nouns", "de")).toHaveLength(1);
  });

  it("accepts separable, reflexive and -eln/-ern verbs as infinitives", () => {
    for (const verb of ["aufstehen(Irr)", "einkaufen", "sich freuen", "lächeln", "wandern"]) {
      expect(answerIssues(verb, "verbs", "de")).toEqual([]);
    }
    expect(answerIssues("geht", "verbs", "de").join()).toContain("a German infinitive ending in -n");
    expect(wrongAnswerIssues("gehen(Irr)", "verbs", "de")).toHaveLength(1);
  });

  it("wants adjectives and adverbs in lowercase", () => {
    expect(answerIssues("grün", "adjectives", "de")).toEqual([]);
    expect(answerIssues("Grün", "adjectives", "de").join()).toContain("must be lowercase");
    expect(answerIssues("Immer", "adverbs", "de").join()).toContain("must be lowercase");
  });

  it("treats ß and ss as the same answer, so they cannot compete as options", () => {
    const issues = validateGeneratedTheme(
      [{ word: "street", answer: "die Straße", wrongAnswers: ["die Strasse", "der Weg", "das Haus"] }],
      "nouns",
      "de"
    );
    expect(issues.join()).toMatch(/Straße|Strasse/);
  });
});

describe("Spanish words keep their own rules", () => {
  it("refuses plurals only where they can be told by the ending", () => {
    expect(answerIssues("rojos", "adjectives", "es").join()).toContain("plural");
  });

  it("accepts adverbs that end like a plural", () => {
    for (const adverb of ["más", "menos", "lejos", "detrás", "además", "quizás", "apenas"]) {
      expect(answerIssues(adverb, "adverbs", "es")).toEqual([]);
      expect(wrongAnswerIssues(adverb, "adverbs", "es")).toEqual([]);
    }
  });

  it("accepts reflexive infinitives, which French and German themes can ask for", () => {
    for (const verb of ["lavarse", "ponerse(Irr)", "irse(Irr)", "reírse(Irr)"]) {
      expect(answerIssues(verb, "verbs", "es")).toEqual([]);
    }
    expect(wrongAnswerIssues("peinarse", "verbs", "es")).toEqual([]);
    for (const verb of ["lavase", "se lava", "clase"]) {
      expect(answerIssues(verb, "verbs", "es").join()).toContain("a Spanish infinitive");
    }
  });

  it("does not take a French or German article", () => {
    expect(answerIssues("le livre", "nouns", "es")).toHaveLength(1);
    expect(answerIssues("der Tisch", "nouns", "es")).toHaveLength(1);
  });
});

describe("adding a language to existing items", () => {
  it("accepts the same items in the same order, whatever their casing", () => {
    expect(validateItemsMatchReferences(["Bread", "the milk"], ["bread", "the milk"], "Word")).toEqual([]);
  });

  it("refuses swapped, renamed and missing items", () => {
    expect(validateItemsMatchReferences(["milk", "bread"], ["bread", "milk"], "Word")).toHaveLength(2);
    expect(validateItemsMatchReferences(["friend (f)"], ["friend (m)"], "Word")).toHaveLength(1);
    expect(validateItemsMatchReferences(["loaf"], ["bread"], "Word")).toEqual([
      'Word 1: must be "bread", got "loaf".',
    ]);
    expect(validateItemsMatchReferences(["bread"], ["bread", "milk"], "Word")).toEqual([
      "Expected 2 items, got 1.",
    ]);
  });
});
