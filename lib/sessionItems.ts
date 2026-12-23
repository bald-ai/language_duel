/**
 * Session item plumbing: themes flatten into a mixed `SessionItem[]` (word and
 * sentence variants, in one learning language) that the deck shuffles into one
 * playable order. Word items
 * preserve the historical flat fields so reads after a `kind === "word"` narrow
 * keep working unchanged.
 */

import type { Id } from "./types";
import type { LearningLanguage } from "./languages";
import {
  projectSentenceRounds,
  projectThemeWords,
  type ThemeItems,
} from "./themes/languageVersions";
import { isSentenceTheme } from "./themes/themeContent";
import {
  normalizeSentenceFreeWordPositions,
  normalizeSentenceWordMeanings,
} from "./themes/sentenceValidation";

export interface SessionWordItem {
  kind: "word";
  word: string;
  answer: string;
  wrongAnswers: string[];
  ttsStorageId?: Id<"_storage">;
  themeId: Id<"themes">;
  themeName: string;
}

export interface SessionSentenceItem {
  kind: "sentence";
  englishPrompt: string;
  targetSentence: string;
  wordMeanings: string[];
  freeWordPositions: number[];
  distractors: string[];
  ttsStorageId?: Id<"_storage">;
  themeId: Id<"themes">;
  themeName: string;
}

export type SessionItem = SessionWordItem | SessionSentenceItem;

type SessionThemeIdentity = {
  _id: Id<"themes">;
  name: string;
};

export type SessionThemeInput = SessionThemeIdentity & ThemeItems;

/** Flatten one theme into its session items. Word and sentence themes diverge here. */
export function buildSessionItemsForTheme(
  theme: SessionThemeInput,
  language: LearningLanguage
): SessionItem[] {
  if (isSentenceTheme(theme)) {
    const rounds = projectSentenceRounds(theme.sentenceRounds, language);
    return rounds.map((round): SessionSentenceItem => ({
      kind: "sentence",
      englishPrompt: round.englishPrompt,
      targetSentence: round.targetSentence,
      wordMeanings: normalizeSentenceWordMeanings(
        round.targetSentence,
        round.wordMeanings
      ),
      freeWordPositions: normalizeSentenceFreeWordPositions(
        round.targetSentence,
        round.freeWordPositions
      ),
      distractors: [...round.distractors],
      ttsStorageId: round.ttsStorageId,
      themeId: theme._id,
      themeName: theme.name,
    }));
  }
  const words = projectThemeWords(theme.words, language);
  return words.map((word): SessionWordItem => ({
    kind: "word",
    word: word.word,
    answer: word.answer,
    wrongAnswers: word.wrongAnswers,
    ttsStorageId: word.ttsStorageId,
    themeId: theme._id,
    themeName: theme.name,
  }));
}

/** Mixed-content deck: flatten every selected theme and concatenate. */
export function buildSessionItems(
  themes: SessionThemeInput[],
  language: LearningLanguage
): SessionItem[] {
  return themes.flatMap((theme) => buildSessionItemsForTheme(theme, language));
}

export function getUniqueThemeIds(
  sessionItems: Array<Pick<SessionItem, "themeId">>
): Id<"themes">[] {
  const seen = new Set<string>();
  const themeIds: Id<"themes">[] = [];

  for (const item of sessionItems) {
    const key = String(item.themeId);
    if (seen.has(key)) continue;
    seen.add(key);
    themeIds.push(item.themeId);
  }

  return themeIds;
}

export function summarizeThemeNames(themeNames: string[]): string {
  if (themeNames.length === 0) return "Theme";
  if (themeNames.length === 1) return themeNames[0];
  return `${themeNames.length} themes`;
}

export function summarizeThemes(themes: Array<Pick<SessionThemeInput, "name">>): string {
  return summarizeThemeNames(themes.map((theme) => theme.name));
}

export function isSessionWordItem(item: SessionItem): item is SessionWordItem {
  return item.kind === "word";
}

export function isSessionSentenceItem(item: SessionItem): item is SessionSentenceItem {
  return item.kind === "sentence";
}

/** The item's English side, which is the same in every language. */
export function getSessionItemPrompt(item: SessionItem): string {
  return item.kind === "word" ? item.word : item.englishPrompt;
}

/** What the item is called in its learning language. */
export function getSessionItemAnswer(item: SessionItem): string {
  return item.kind === "word" ? item.answer : item.targetSentence;
}
