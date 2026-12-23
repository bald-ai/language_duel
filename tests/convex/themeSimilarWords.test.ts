/**
 * "friend (m)" and "friend (f)" are two English words. The same notes end a
 * French answer, where they are ignored, so saving must not mix the two up.
 */

import { describe, expect, it } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import { createTheme, updateTheme } from "@/convex/themes";
import type { LearningLanguage } from "@/lib/languages";
import type { EditedRow } from "@/lib/themes/languageVersions";
import type { WordEntry } from "@/lib/types";
import { DuelTable } from "./testUtils/duelTable";

const DECOYS: Record<"es" | "fr", string[]> = {
  es: ["el vecino", "la vecina", "el primo", "la prima", "el hermano", "la hermana"],
  fr: ["le voisin", "la voisine", "le cousin", "la cousine", "le frère", "la sœur"],
};

function rowsOf(language: "es" | "fr", answers: Record<string, string>): WordEntry[] {
  return Object.entries(answers).map(([word, answer]) => ({
    word,
    answer,
    wrongAnswers: DECOYS[language],
  }));
}

const SPANISH = rowsOf("es", { "friend (m)": "el amigo", "friend (f)": "la amiga" });
const FRENCH = rowsOf("fr", { "friend (m)": "l'ami (m)", "friend (f)": "l'amie (f)" });

async function saveThemeInBothLanguages() {
  const { alice, backend } = new DuelTable();
  const themeId = await backend.run<object, Id<"themes">>(createTheme, alice, {
    name: "PEOPLE",
    description: "People",
    language: "es",
    contentType: "word",
    wordType: "nouns",
    words: SPANISH,
  });
  const save = (
    language: LearningLanguage,
    words: EditedRow<WordEntry>[],
    { keepOtherLanguagesOnRename = true, removedPrompts = [] as string[] } = {}
  ) =>
    backend.run(updateTheme, alice, { themeId, language, words, keepOtherLanguagesOnRename, removedPrompts });
  await save("es", SPANISH);
  await save("fr", FRENCH);
  const getAnswers = () => {
    const theme = backend.get(themeId);
    if (theme.contentType !== "word") throw new Error("Expected a word theme");
    return theme.words.map(({ word, versions }) => [word, versions.es?.answer, versions.fr?.answer]);
  };
  return { save, getAnswers };
}

describe("English words that differ only in (m) or (f)", () => {
  it("can be saved together, edited and given another language", async () => {
    const { getAnswers } = await saveThemeInBothLanguages();
    expect(getAnswers()).toEqual([
      ["friend (m)", "el amigo", "l'ami (m)"],
      ["friend (f)", "la amiga", "l'amie (f)"],
    ]);
  });

  it("lose the other language when one is renamed into the other", async () => {
    const { save, getAnswers } = await saveThemeInBothLanguages();
    const [renamed] = rowsOf("es", { "friend (f)": "la amiga" });
    await save("es", [{ ...renamed, sourcePrompt: "friend (m)" }], {
      keepOtherLanguagesOnRename: false,
      removedPrompts: ["friend (f)"],
    });
    expect(getAnswers()).toEqual([["friend (f)", "la amiga", undefined]]);
  });
});
