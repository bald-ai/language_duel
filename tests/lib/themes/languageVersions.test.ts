import { describe, expect, it } from "vitest";
import {
  countItemsWithLanguage,
  dropRowsOfGoneItems,
  findRepeatedWord,
  getLanguagesAffectedByRenames,
  getLostEdits,
  getReadyLanguages,
  getRemovedPrompts,
  getStartedLanguages,
  isThemeReadyForLanguage,
  mergeThemeSentenceRounds,
  mergeThemeWords,
  projectSentenceRounds,
  projectThemeWords,
  replaceWordVersions,
  toEditedRows,
  type EditedRow,
  type ThemeWord,
} from "@/lib/themes/languageVersions";
import { areThemeWordsEqual } from "@/lib/themes/wordEditing";
import type { LearningLanguage } from "@/lib/languages";
import type { WordEntry } from "@/lib/types";
import { MULTILINGUAL_SENTENCES, MULTILINGUAL_WORDS } from "@/tests/testUtils/multilingualThemes";

const version = (answer: string) => ({ answer, wrongAnswers: [`${answer} 1`, `${answer} 2`] });
const row = (word: string, answer: string): WordEntry => ({ word, ...version(answer) });

const COFFEE: ThemeWord = {
  word: "coffee",
  versions: { es: version("el café"), fr: version("le café"), de: version("der Kaffee") },
};
const TEA: ThemeWord = { word: "tea", versions: { es: version("el té"), fr: version("le thé") } };
const MILK: ThemeWord = { word: "milk", versions: { fr: version("le lait") } };

function merge(
  words: ThemeWord[],
  rows: EditedRow<WordEntry>[],
  language: LearningLanguage,
  keepOtherLanguagesOnRename = true,
  removedPrompts: string[] = []
): ThemeWord[] {
  return mergeThemeWords({ words, rows, language, keepOtherLanguagesOnRename, removedPrompts });
}

/** What the editor holds when it opens a theme in one language. */
const openEditor = (words: ThemeWord[], language: LearningLanguage) =>
  toEditedRows(projectThemeWords(words, language));

describe("which languages a theme can be played in", () => {
  const theme = { contentType: "word" as const, words: [COFFEE, TEA] };

  it("needs every item in a language", () => {
    expect(getReadyLanguages(theme)).toEqual(["es", "fr"]);
    expect(isThemeReadyForLanguage(theme, "de")).toBe(false);
    expect(countItemsWithLanguage(theme, "de")).toBe(1);
    expect(getStartedLanguages(theme)).toEqual(["es", "fr", "de"]);
  });

  it("is none for an empty theme", () => {
    expect(getReadyLanguages({ contentType: "word", words: [] })).toEqual([]);
  });

  it("works the same for sentences", () => {
    const sentences = { contentType: "sentence" as const, sentenceRounds: MULTILINGUAL_SENTENCES };
    expect(getReadyLanguages(sentences)).toEqual(["es", "fr", "de"]);
  });
});

describe("editing one language of a shared theme", () => {
  it("changes nothing when the rows are saved untouched", () => {
    for (const language of ["es", "fr", "de"] as const) {
      const words = MULTILINGUAL_WORDS;
      expect(merge(words, openEditor(words, language), language)).toEqual(words);
    }
  });

  it("replaces only the edited language", () => {
    const rows = openEditor([COFFEE], "fr").map((entry) => ({ ...entry, ...version("le kawa") }));
    expect(merge([COFFEE], rows, "fr")).toEqual([
      { word: "coffee", versions: { ...COFFEE.versions, fr: version("le kawa") } },
    ]);
  });

  it("keeps items the edited language does not have yet", () => {
    const merged = merge([COFFEE, MILK], openEditor([COFFEE, MILK], "es"), "es");
    expect(merged).toEqual([COFFEE, MILK]);
  });

  it("fills in a language for the items it was missing", () => {
    const merged = merge([TEA, MILK], [row("tea", "der Tee"), row("milk", "die Milch")], "de");
    expect(merged.map(({ versions }) => Object.keys(versions).sort())).toEqual([
      ["de", "es", "fr"],
      ["de", "fr"],
    ]);
  });

  it("removes an item for everyone when its row is deleted", () => {
    const opened = openEditor([COFFEE, TEA], "es");
    const rows = opened.slice(1);
    expect(merge([COFFEE, TEA], rows, "es", true, getRemovedPrompts(opened, rows))).toEqual([TEA]);
  });

  it("adds a new row as an item in this language only", () => {
    const rows = [...openEditor([COFFEE], "es"), row("water", "el agua")];
    expect(merge([COFFEE], rows, "es")[1]).toEqual({
      word: "water",
      versions: { es: version("el agua") },
    });
  });

  it("keeps recordings of the other languages", () => {
    const rows = openEditor(MULTILINGUAL_WORDS, "es").map(({ ttsStorageId: _removed, ...entry }) => entry);
    const merged = merge(MULTILINGUAL_WORDS, rows, "es");
    expect(merged[0].versions.es?.ttsStorageId).toBeUndefined();
    expect(merged[0].versions.fr).toEqual(MULTILINGUAL_WORDS[0].versions.fr);
  });
});

describe("renaming an item's English text", () => {
  const renamed = () => openEditor([COFFEE, TEA], "es").map((entry, index) =>
    index === 0 ? { ...entry, word: "black coffee" } : entry
  );

  it("keeps the other languages after a small fix", () => {
    const [item] = merge([COFFEE, TEA], renamed(), "es", true);
    expect(item).toEqual({ word: "black coffee", versions: COFFEE.versions });
  });

  it("drops them when the item means something else now", () => {
    const [item, untouched] = merge([COFFEE, TEA], renamed(), "es", false);
    expect(item).toEqual({ word: "black coffee", versions: { es: version("el café") } });
    expect(untouched).toEqual(TEA);
  });

  it("does not count a change of casing or spacing as a rename", () => {
    const rows = openEditor([COFFEE], "es").map((entry) => ({ ...entry, word: " Coffee" }));
    expect(merge([COFFEE], rows, "es", false)[0].versions).toEqual(COFFEE.versions);
  });

  it("names the languages a rename affects", () => {
    const theme = { contentType: "word" as const, words: [COFFEE, TEA] };
    expect(getLanguagesAffectedByRenames(theme, renamed(), "es")).toEqual(["fr", "de"]);
    expect(getLanguagesAffectedByRenames(theme, openEditor(theme.words, "es"), "es")).toEqual([]);
  });

  it("asks about words that differ only in a note like (m) or (f)", () => {
    const friend = { word: "friend (m)", versions: { es: version("el amigo"), fr: version("l'ami (m)") } };
    const rows = openEditor([friend], "es").map((entry) => ({ ...entry, word: "friend (f)" }));
    expect(getLanguagesAffectedByRenames({ contentType: "word", words: [friend] }, rows, "es")).toEqual(["fr"]);
    expect(merge([friend], rows, "es", false)).toEqual([
      { word: "friend (f)", versions: { es: version("el amigo") } },
    ]);
  });

  it("keeps two items apart when their English is swapped", () => {
    const [coffee, tea] = openEditor([COFFEE, TEA], "es");
    const merged = merge(
      [COFFEE, TEA],
      [{ ...coffee, word: "tea" }, { ...tea, word: "coffee" }],
      "es"
    );
    expect(merged.map(({ word, versions }) => [word, versions.fr?.answer])).toEqual([
      ["tea", "le café"],
      ["coffee", "le thé"],
    ]);
  });
});

describe("two players editing different languages of one theme", () => {
  it("keeps both changes, whoever saves last", () => {
    // Both open the theme before either saves.
    const spanishRows = openEditor([COFFEE, TEA], "es").map((entry) => ({ ...entry, ...version("nuevo") }));
    const frenchRows = openEditor([COFFEE, TEA], "fr").map((entry) => ({ ...entry, ...version("nouveau") }));

    const saved = merge(merge([COFFEE, TEA], spanishRows, "es"), frenchRows, "fr");
    for (const { versions } of saved) {
      expect(versions.es?.answer).toBe("nuevo");
      expect(versions.fr?.answer).toBe("nouveau");
    }
  });

  /** Bob opened the theme in German before Alice saved; he changes nothing but the coffee. */
  function saveBobsGerman(themeAfterAlice: ThemeWord[], opened: ThemeWord[], removed: string[] = []) {
    const rows = openEditor(opened, "de")
      .filter((entry) => !removed.includes(entry.word))
      .map((entry) => (entry.word === "coffee" ? { ...entry, ...version("der Espresso") } : entry));
    const current = dropRowsOfGoneItems({ contentType: "word", words: themeAfterAlice }, rows);
    return merge(themeAfterAlice, current, "de", true, removed);
  }
  const GERMAN_TEA: ThemeWord = { word: "tea", versions: { ...TEA.versions, de: version("der Tee") } };
  const espresso = { word: "coffee", versions: { ...COFFEE.versions, de: version("der Espresso") } };

  it("keeps a word the partner renamed, with all its languages", () => {
    const greenTea = { ...GERMAN_TEA, word: "green tea" };
    expect(saveBobsGerman([COFFEE, greenTea], [COFFEE, GERMAN_TEA])).toEqual([espresso, greenTea]);
  });

  it("lists the edits that were left out, but not saved, new or untouched rows", () => {
    const openedRows = projectThemeWords([COFFEE, GERMAN_TEA], "de");
    const [coffee, tea] = toEditedRows(openedRows);
    const lostEdits = (rows: EditedRow<WordEntry>[], saved: ThemeWord[]) =>
      getLostEdits<WordEntry>({
        openedRows,
        rows,
        savedRows: projectThemeWords(saved, "de"),
        areRowsEqual: areThemeWordsEqual,
      });
    const editedTea = { ...tea, ...version("der Schwarztee") };
    const water = row("water", "das Wasser");
    expect(lostEdits([coffee, editedTea, water], [COFFEE])).toEqual(["tea"]);
    expect(lostEdits([coffee, { ...editedTea, word: "black tea" }], [COFFEE])).toEqual(["tea"]);
    expect(lostEdits([coffee, tea], [COFFEE])).toEqual([]);
    expect(lostEdits([coffee, editedTea], [COFFEE, GERMAN_TEA])).toEqual([]);
  });

  it("does not bring back a word the partner deleted", () => {
    expect(saveBobsGerman([COFFEE], [COFFEE, GERMAN_TEA])).toEqual([espresso]);
  });

  it("keeps a word the partner added, in whichever languages", () => {
    expect(saveBobsGerman([COFFEE, GERMAN_TEA, MILK], [COFFEE])).toEqual([espresso, GERMAN_TEA, MILK]);
  });

  it("still deletes what this player removed", () => {
    expect(saveBobsGerman([COFFEE, GERMAN_TEA, MILK], [COFFEE, GERMAN_TEA], ["tea"])).toEqual([espresso, MILK]);
  });
});

describe("sentences", () => {
  it("merge the same way as words", () => {
    const rows = toEditedRows(projectSentenceRounds(MULTILINGUAL_SENTENCES, "de"));
    expect(
      mergeThemeSentenceRounds({
        sentenceRounds: MULTILINGUAL_SENTENCES,
        rows,
        language: "de",
        keepOtherLanguagesOnRename: true,
        removedPrompts: [],
      })
    ).toEqual(MULTILINGUAL_SENTENCES);
  });

  it("can share an English text, so deleting one of them removes just that one", () => {
    const opened = toEditedRows(
      projectSentenceRounds([MULTILINGUAL_SENTENCES[0], MULTILINGUAL_SENTENCES[0]], "de")
    );
    expect(getRemovedPrompts(opened, opened)).toEqual([]);
    expect(getRemovedPrompts(opened, opened.slice(1))).toEqual([MULTILINGUAL_SENTENCES[0].englishPrompt]);
  });
});

describe("findRepeatedWord", () => {
  it("finds an English word that two languages added separately", () => {
    expect(findRepeatedWord([COFFEE, MILK])).toBeUndefined();
    expect(
      findRepeatedWord([COFFEE, { word: "Coffee", versions: { de: version("der Kaffee") } }])
    ).toBe("Coffee");
  });

  it("lets words differ only in a note like (m) or (f)", () => {
    const friends = ["friend (m)", "friend (f)"].map((word) => ({ ...COFFEE, word }));
    expect(findRepeatedWord(friends)).toBeUndefined();
  });
});

describe("replaceWordVersions", () => {
  it("writes rows back past items without the language", () => {
    const rows = projectThemeWords([COFFEE, MILK, TEA], "es").map((entry) => ({
      ...entry,
      answer: entry.answer.toUpperCase(),
    }));
    const replaced = replaceWordVersions([COFFEE, MILK, TEA], rows, "es");
    expect(replaced.map(({ versions }) => versions.es?.answer)).toEqual(["EL CAFÉ", undefined, "EL TÉ"]);
    expect(replaced[1]).toBe(MILK);
  });
});
