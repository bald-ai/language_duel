/**
 * Theme items and their language versions.
 *
 * A theme is one topic shared by everyone who plays it. Each item is one
 * English concept, and `versions` holds how each language says it:
 *
 *   { word: "coffee", versions: { es: { answer: "el café", … }, fr: { … } } }
 *
 * Both players of a duel get the same item in their own language, so the
 * versions live inside the item and can never drift out of step.
 *
 * Most code works in one language at a time. It reads flat rows (`WordEntry`,
 * `SentenceRoundInput`) through the projections here and writes them back
 * through the merges.
 */

import { LEARNING_LANGUAGES, type LearningLanguage } from "../languages";
import { normalizeEnglishPrompt } from "../stringUtils";
import type { Id, WordEntry } from "../types";
import type { SentenceRoundInput } from "./sentenceTypes";

export interface WordVersion {
  answer: string;
  wrongAnswers: string[];
  ttsStorageId?: Id<"_storage">;
}

export interface SentenceVersion {
  targetSentence: string;
  wordMeanings: string[];
  freeWordPositions: number[];
  distractors: string[];
  ttsStorageId?: Id<"_storage">;
}

export type LanguageVersions<TVersion> = Partial<Record<LearningLanguage, TVersion>>;

export interface ThemeWord {
  word: string;
  versions: LanguageVersions<WordVersion>;
}

export interface ThemeSentenceRound {
  englishPrompt: string;
  versions: LanguageVersions<SentenceVersion>;
}

/** A complete sentence row: `SentenceRoundInput` with its optional parts filled in. */
export type SentenceRoundRow = SentenceVersion & { englishPrompt: string };

/**
 * An edited row and the English text of the saved item it came from. New rows
 * have no `sourcePrompt`.
 */
export type EditedRow<TRow> = TRow & { sourcePrompt?: string };

type VersionedItem = { versions: LanguageVersions<{ ttsStorageId?: Id<"_storage"> }> };

export type ThemeItems =
  | { contentType: "word"; words: ThemeWord[] }
  | { contentType: "sentence"; sentenceRounds: ThemeSentenceRound[] };

export function getThemeItems(theme: ThemeItems): VersionedItem[] {
  return theme.contentType === "word" ? theme.words : theme.sentenceRounds;
}

// ---------------------------------------------------------------------------
// Readiness
// ---------------------------------------------------------------------------

export function countItemsWithLanguage(theme: ThemeItems, language: LearningLanguage): number {
  return getThemeItems(theme).filter((item) => item.versions[language] !== undefined).length;
}

/**
 * A theme can be played in a language once every item has that version, so a
 * duel never silently shrinks to the items both players happen to share.
 */
export function isThemeReadyForLanguage(theme: ThemeItems, language: LearningLanguage): boolean {
  const items = getThemeItems(theme);
  return items.length > 0 && countItemsWithLanguage(theme, language) === items.length;
}

export function getReadyLanguages(theme: ThemeItems): LearningLanguage[] {
  return LEARNING_LANGUAGES.filter((language) => isThemeReadyForLanguage(theme, language));
}

/** Languages the theme has at least one item in. */
export function getStartedLanguages(theme: ThemeItems): LearningLanguage[] {
  return LEARNING_LANGUAGES.filter((language) => countItemsWithLanguage(theme, language) > 0);
}

// ---------------------------------------------------------------------------
// One language at a time
// ---------------------------------------------------------------------------

export function projectThemeWords(words: readonly ThemeWord[], language: LearningLanguage): WordEntry[] {
  return words.flatMap(({ word, versions }) => {
    const version = versions[language];
    return version ? [{ word, ...version }] : [];
  });
}

export function projectSentenceRounds(
  rounds: readonly ThemeSentenceRound[],
  language: LearningLanguage
): SentenceRoundRow[] {
  return rounds.flatMap(({ englishPrompt, versions }) => {
    const version = versions[language];
    return version ? [{ englishPrompt, ...version }] : [];
  });
}

function toWordVersion({ answer, wrongAnswers, ttsStorageId }: WordEntry): WordVersion {
  return { answer, wrongAnswers, ...(ttsStorageId === undefined ? {} : { ttsStorageId }) };
}

function toSentenceVersion(row: SentenceRoundRow): SentenceVersion {
  return {
    targetSentence: row.targetSentence,
    wordMeanings: row.wordMeanings,
    freeWordPositions: row.freeWordPositions,
    distractors: row.distractors,
    ...(row.ttsStorageId === undefined ? {} : { ttsStorageId: row.ttsStorageId }),
  };
}

export function buildThemeWords(rows: readonly WordEntry[], language: LearningLanguage): ThemeWord[] {
  return rows.map((row) => ({ word: row.word, versions: { [language]: toWordVersion(row) } }));
}

export function buildThemeSentenceRounds(
  rows: readonly SentenceRoundRow[],
  language: LearningLanguage
): ThemeSentenceRound[] {
  return rows.map((row) => ({
    englishPrompt: row.englishPrompt,
    versions: { [language]: toSentenceVersion(row) },
  }));
}

// ---------------------------------------------------------------------------
// Merging edits back
// ---------------------------------------------------------------------------

interface MergeInput<TItem extends VersionedItem, TRow> {
  items: readonly TItem[];
  rows: readonly EditedRow<TRow>[];
  language: LearningLanguage;
  /**
   * What happens to an item's other languages when its English text changes:
   * keep them (a spelling fix) or drop them (it means something else now).
   */
  keepOtherLanguagesOnRename: boolean;
  /** English texts of the items that were deleted in the editor. */
  removedPrompts: readonly string[];
  promptOfItem: (item: TItem) => string;
  promptOfRow: (row: TRow) => string;
  buildItem: (row: TRow, otherVersions: TItem["versions"]) => TItem;
}

/**
 * Merge one language's edited rows into the shared items. Only that language is
 * touched, and only the removed items go. Any other item without a row is kept:
 * it isn't written in this language yet, or a partner changed it meanwhile.
 */
function mergeEditedRows<TItem extends VersionedItem, TRow>({
  items,
  rows,
  language,
  keepOtherLanguagesOnRename,
  removedPrompts,
  promptOfItem,
  promptOfRow,
  buildItem,
}: MergeInput<TItem, TRow>): TItem[] {
  const unmatched = [...items];
  const takeWhere = (prompt: string, canTake: (item: TItem) => boolean): TItem | undefined => {
    const key = normalizeEnglishPrompt(prompt);
    const index = unmatched.findIndex(
      (item) => canTake(item) && normalizeEnglishPrompt(promptOfItem(item)) === key
    );
    return index === -1 ? undefined : unmatched.splice(index, 1)[0];
  };
  // Sentences can share an English text. The one written in this language is the
  // one the editor showed; another may be a partner's, in their language only.
  const takeWritten = (prompt: string) =>
    takeWhere(prompt, (item) => item.versions[language] !== undefined);
  const takeItem = (prompt: string) => takeWritten(prompt) ?? takeWhere(prompt, () => true);

  // Rows that name their source claim it first, so a new row can't take an item
  // that a later row is still editing.
  const sources = rows.map((row) =>
    row.sourcePrompt === undefined ? undefined : takeItem(row.sourcePrompt)
  );
  const mergedItems = rows.map((row, index) => {
    const source = sources[index] ?? takeItem(promptOfRow(row));
    if (!source) return buildItem(row, {});

    const renamed =
      normalizeEnglishPrompt(promptOfItem(source)) !== normalizeEnglishPrompt(promptOfRow(row));
    if (renamed && !keepOtherLanguagesOnRename) return buildItem(row, {});

    const otherVersions = { ...source.versions };
    delete otherVersions[language];
    return buildItem(row, otherVersions);
  });

  removedPrompts.forEach(takeWritten);
  return [...mergedItems, ...unmatched];
}

export function mergeThemeWords(args: {
  words: readonly ThemeWord[];
  rows: readonly EditedRow<WordEntry>[];
  language: LearningLanguage;
  keepOtherLanguagesOnRename: boolean;
  removedPrompts: readonly string[];
}): ThemeWord[] {
  const { words, language, ...rest } = args;
  return mergeEditedRows<ThemeWord, WordEntry>({
    ...rest,
    items: words,
    language,
    promptOfItem: (item) => item.word,
    promptOfRow: (row) => row.word,
    buildItem: (row, otherVersions) => ({
      word: row.word,
      versions: { ...otherVersions, [language]: toWordVersion(row) },
    }),
  });
}

export function mergeThemeSentenceRounds(args: {
  sentenceRounds: readonly ThemeSentenceRound[];
  rows: readonly EditedRow<SentenceRoundRow>[];
  language: LearningLanguage;
  keepOtherLanguagesOnRename: boolean;
  removedPrompts: readonly string[];
}): ThemeSentenceRound[] {
  const { sentenceRounds, language, ...rest } = args;
  return mergeEditedRows<ThemeSentenceRound, SentenceRoundRow>({
    ...rest,
    items: sentenceRounds,
    language,
    promptOfItem: (item) => item.englishPrompt,
    promptOfRow: (row) => row.englishPrompt,
    buildItem: (row, otherVersions) => ({
      englishPrompt: row.englishPrompt,
      versions: { ...otherVersions, [language]: toSentenceVersion(row) },
    }),
  });
}

/**
 * The first English word that appears twice. Each row list is checked on its
 * own, so this catches a new word that the theme already has in another
 * language only.
 */
export function findRepeatedWord(words: readonly ThemeWord[]): string | undefined {
  const seen = new Set<string>();
  return words.find(({ word }) => {
    const key = normalizeEnglishPrompt(word);
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  })?.word;
}

/** Write a language's rows back in place. `rows` must be parallel to its projection. */
export function replaceWordVersions(
  words: readonly ThemeWord[],
  rows: readonly WordEntry[],
  language: LearningLanguage
): ThemeWord[] {
  let rowIndex = 0;
  return words.map((item) =>
    item.versions[language]
      ? { ...item, versions: { ...item.versions, [language]: toWordVersion(rows[rowIndex++]) } }
      : item
  );
}

export function replaceSentenceVersions(
  sentenceRounds: readonly ThemeSentenceRound[],
  rows: readonly SentenceRoundRow[],
  language: LearningLanguage
): ThemeSentenceRound[] {
  let rowIndex = 0;
  return sentenceRounds.map((item) =>
    item.versions[language]
      ? { ...item, versions: { ...item.versions, [language]: toSentenceVersion(rows[rowIndex++]) } }
      : item
  );
}

// ---------------------------------------------------------------------------
// Editing
// ---------------------------------------------------------------------------

/** The English text of an editor row, for either kind of theme. */
export const getRowPrompt = (row: WordEntry | SentenceRoundInput): string =>
  "word" in row ? row.word : row.englishPrompt;

/** Rows for the editor, each remembering the saved English text it came from. */
export function toEditedRows<TRow extends WordEntry | SentenceRoundInput>(
  rows: readonly TRow[]
): EditedRow<TRow>[] {
  return rows.map((row) => ({ ...row, sourcePrompt: getRowPrompt(row) }));
}

/** English texts of the rows the editor opened with that have since been deleted in it. */
export function getRemovedPrompts(
  openedRows: readonly (WordEntry | SentenceRoundInput)[],
  rows: readonly EditedRow<WordEntry | SentenceRoundInput>[]
): string[] {
  // Two sentences can share one English text, so each row accounts for one of them.
  const remaining = rows.flatMap((row) =>
    row.sourcePrompt === undefined ? [] : [normalizeEnglishPrompt(row.sourcePrompt)]
  );
  return openedRows.map(getRowPrompt).filter((prompt) => {
    const index = remaining.indexOf(normalizeEnglishPrompt(prompt));
    if (index === -1) return true;
    remaining.splice(index, 1);
    return false;
  });
}

/**
 * English texts of the edits that a save left out: their item is gone, because a
 * partner renamed or deleted it after the editor was opened. Rows this player
 * had not touched are not listed.
 */
export function getLostEdits<TRow extends WordEntry | SentenceRoundInput>({
  openedRows,
  rows,
  savedRows,
  areRowsEqual,
}: {
  openedRows: readonly TRow[];
  rows: readonly EditedRow<TRow>[];
  savedRows: readonly TRow[];
  areRowsEqual: (left: readonly TRow[], right: readonly TRow[]) => boolean;
}): string[] {
  const savedPrompts = new Set(savedRows.map((row) => normalizeEnglishPrompt(getRowPrompt(row))));
  return rows.flatMap((row) => {
    const isSaved = savedPrompts.has(normalizeEnglishPrompt(getRowPrompt(row)));
    const isUntouched = openedRows.some((opened) => areRowsEqual([opened], [row]));
    return row.sourcePrompt === undefined || isSaved || isUntouched ? [] : [row.sourcePrompt];
  });
}

/**
 * Leaves out rows whose item is gone: a partner renamed or deleted it after this
 * editor was opened. Saving such a row would bring the item back a second time.
 */
export function dropRowsOfGoneItems<TRow>(
  theme: ThemeItems,
  rows: readonly EditedRow<TRow>[]
): EditedRow<TRow>[] {
  const prompts = new Set(
    (theme.contentType === "word"
      ? theme.words.map((item) => item.word)
      : theme.sentenceRounds.map((item) => item.englishPrompt)
    ).map(normalizeEnglishPrompt)
  );
  return rows.filter(
    (row) => row.sourcePrompt === undefined || prompts.has(normalizeEnglishPrompt(row.sourcePrompt))
  );
}

/** Other languages that would be affected by the English edits in these rows. */
export function getLanguagesAffectedByRenames(
  theme: ThemeItems,
  rows: readonly EditedRow<WordEntry | SentenceRoundInput>[],
  language: LearningLanguage
): LearningLanguage[] {
  const renamedSources = new Set(
    rows.flatMap((row) => {
      if (row.sourcePrompt === undefined) return [];
      const source = normalizeEnglishPrompt(row.sourcePrompt);
      return source === normalizeEnglishPrompt(getRowPrompt(row)) ? [] : [source];
    })
  );
  const renamedItems =
    theme.contentType === "word"
      ? theme.words.filter((item) => renamedSources.has(normalizeEnglishPrompt(item.word)))
      : theme.sentenceRounds.filter((item) =>
          renamedSources.has(normalizeEnglishPrompt(item.englishPrompt))
        );
  return LEARNING_LANGUAGES.filter(
    (other) => other !== language && renamedItems.some((item) => item.versions[other])
  );
}

