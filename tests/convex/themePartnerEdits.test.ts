/**
 * Two partners edit one theme at the same time, each in their own language.
 * Bob's German editor still holds the theme as it was before Alice saved.
 */

import { describe, expect, it } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import { updateTheme } from "@/convex/themes";
import type { LearningLanguage } from "@/lib/languages";
import {
  getRemovedPrompts,
  projectSentenceRounds,
  projectThemeWords,
  toEditedRows,
} from "@/lib/themes/languageVersions";
import { MULTILINGUAL_SENTENCES, MULTILINGUAL_WORDS } from "@/tests/testUtils/multilingualThemes";
import { DuelTable } from "./testUtils/duelTable";

const openWords = (language: LearningLanguage) =>
  toEditedRows(projectThemeWords(MULTILINGUAL_WORDS, language));
const openSentences = (language: LearningLanguage) =>
  toEditedRows(projectSentenceRounds(MULTILINGUAL_SENTENCES, language));
type SentenceRows = ReturnType<typeof openSentences>;

const [, STREET, KEY] = MULTILINGUAL_WORDS;

function shareTheme(table: DuelTable, themeId: Id<"themes">) {
  table.backend.patch(themeId, { visibility: "shared", friendsCanEdit: true });
  const save = (player: Id<"users">, changes: object) =>
    table.backend.run(updateTheme, player, { themeId, keepOtherLanguagesOnRename: true, ...changes });
  return {
    aliceSaves: (changes: object) => save(table.alice, changes),
    bobSaves: (changes: object) => save(table.bob, changes),
  };
}

function shareWords() {
  const table = new DuelTable();
  const themeId = table.addWordTheme();
  const getWords = () => {
    const theme = table.backend.get(themeId);
    if (theme.contentType !== "word") throw new Error("Expected a word theme");
    return theme.words;
  };
  /** The words with their answers. A rename drops the recording of the renamed row. */
  const getAnswers = () =>
    getWords().map(({ word, versions }) => [
      word,
      versions.es?.answer,
      versions.fr?.answer,
      versions.de?.answer,
    ]);
  return { ...shareTheme(table, themeId), getWords, getAnswers };
}

describe("saving German after the partner saved the same theme", () => {
  it("keeps the word they renamed, in every language", async () => {
    const { aliceSaves, bobSaves, getAnswers } = shareWords();
    const bobsRows = openWords("de").map((row) =>
      row.word === "key" ? { ...row, answer: "der Hausschlüssel" } : row
    );
    const [water, ...rest] = openWords("fr");
    await aliceSaves({ language: "fr", words: [{ ...water, word: "tap water" }, ...rest] });
    await bobSaves({ language: "de", words: bobsRows, removedPrompts: [] });

    expect(getAnswers()).toEqual([
      ["street", "la calle", "la rue", "die Straße"],
      ["key", "la llave", "la clé", "der Hausschlüssel"],
      ["tap water", "el agua", "l'eau (f)", "das Wasser"],
    ]);
  });

  it("does not bring back the word they deleted", async () => {
    const { aliceSaves, bobSaves, getWords } = shareWords();
    const bobsRows = openWords("de");
    await aliceSaves({ language: "fr", words: openWords("fr").slice(1), removedPrompts: ["water"] });
    await bobSaves({ language: "de", words: bobsRows, removedPrompts: [] });
    expect(getWords()).toEqual([STREET, KEY]);
  });

  it("changes nothing when every word it was about is gone", async () => {
    const { aliceSaves, bobSaves, getWords } = shareWords();
    const bobsRows = openWords("de").slice(0, 1);
    await aliceSaves({ language: "fr", words: openWords("fr").slice(1), removedPrompts: ["water"] });
    await bobSaves({ language: "de", words: bobsRows, removedPrompts: [] });
    expect(getWords()).toEqual([STREET, KEY]);
  });

  it("works the same for sentences", async () => {
    const table = new DuelTable();
    const themeId = table.addSentenceTheme();
    const { aliceSaves, bobSaves } = shareTheme(table, themeId);
    const bobsRows = openSentences("de");
    const [first, ...rest] = openSentences("fr");
    await aliceSaves({
      language: "fr",
      sentenceRounds: [{ ...first, englishPrompt: "I have coffee every morning" }, ...rest],
    });
    await bobSaves({ language: "de", sentenceRounds: bobsRows, removedPrompts: [] });

    const theme = table.backend.get(themeId);
    if (theme.contentType !== "sentence") throw new Error("Expected a sentence theme");
    expect(theme.sentenceRounds).toHaveLength(MULTILINGUAL_SENTENCES.length);
    const renamed = theme.sentenceRounds.find(
      ({ englishPrompt }) => englishPrompt === "I have coffee every morning"
    );
    expect(renamed?.versions.es?.targetSentence).toBe("Tomo café todas las mañanas");
    expect(renamed?.versions.fr?.targetSentence).toBe("Je bois du café tous les matins");
    expect(renamed?.versions.de?.targetSentence).toBe("Ich trinke jeden Morgen Kaffee");
  });
});

describe("two sentences with the same English, one per language", () => {
  // The French one was renamed to the English text the Spanish one already had.
  const [COFFEE, OTHER] = MULTILINGUAL_SENTENCES;
  const FRENCH_ONLY = { ...COFFEE, versions: { fr: COFFEE.versions.fr } };
  const SPANISH_ONLY = { ...COFFEE, versions: { es: COFFEE.versions.es } };

  async function saveSpanish(edit: (rows: SentenceRows) => SentenceRows) {
    const table = new DuelTable();
    const themeId = table.addSentenceTheme([FRENCH_ONLY, SPANISH_ONLY, OTHER]);
    const opened = toEditedRows(projectSentenceRounds([FRENCH_ONLY, SPANISH_ONLY, OTHER], "es"));
    const rows = edit(opened);
    await shareTheme(table, themeId).bobSaves({
      language: "es",
      sentenceRounds: rows,
      removedPrompts: getRemovedPrompts(opened, rows),
    });
    const theme = table.backend.get(themeId);
    if (theme.contentType !== "sentence") throw new Error("Expected a sentence theme");
    return theme.sentenceRounds;
  }

  it("deletes the one the player saw, not the partner's", async () => {
    const saved = await saveSpanish((rows) => rows.slice(1));
    expect(saved).toEqual([OTHER, FRENCH_ONLY]);
  });

  it("stores neither of them twice when another sentence is edited", async () => {
    const saved = await saveSpanish(([coffee, other]) => [
      coffee,
      { ...other, distractors: [...other.distractors].reverse() },
    ]);
    expect(saved.map(({ versions }) => Object.keys(versions).sort())).toEqual([
      ["es"],
      ["de", "es", "fr"],
      ["fr"],
    ]);
  });
});
