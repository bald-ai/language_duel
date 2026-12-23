import { THEME_NAME_MAX_LENGTH } from "../../lib/themes/constants";
import { LEARNING_LANGUAGES } from "../../lib/languages";
import type {
  LanguageVersions,
  ThemeSentenceRound,
  ThemeWord,
} from "../../lib/themes/languageVersions";
import {
  normalizeThemeDescription,
  normalizeThemeName,
} from "../../lib/themes/serverValidation";

const DUPLICATE_THEME_SUFFIX = "(DUPLICATE)";

export function buildDuplicateThemeName(originalName: string): string {
  const normalizedBaseName = originalName.trim().toUpperCase();
  if (
    normalizedBaseName.length + DUPLICATE_THEME_SUFFIX.length <=
    THEME_NAME_MAX_LENGTH
  ) {
    return `${normalizedBaseName}${DUPLICATE_THEME_SUFFIX}`;
  }

  const maxBaseLength = Math.max(
    1,
    THEME_NAME_MAX_LENGTH - DUPLICATE_THEME_SUFFIX.length
  );
  return `${normalizedBaseName.slice(0, maxBaseLength)}${DUPLICATE_THEME_SUFFIX}`;
}

export function buildDuplicateThemeText(theme: { name: string; description: string }) {
  return {
    name: normalizeThemeName(buildDuplicateThemeName(theme.name)),
    description: normalizeThemeDescription(theme.description),
  };
}

/**
 * A duplicate keeps every language but none of the recordings. The audio files
 * belong to the source theme, so the copy records its own.
 */
function copyVersions<TVersion>(
  versions: LanguageVersions<TVersion>,
  copyVersion: (version: TVersion) => TVersion
): LanguageVersions<TVersion> {
  const copies: LanguageVersions<TVersion> = {};
  for (const language of LEARNING_LANGUAGES) {
    const version = versions[language];
    if (version) copies[language] = copyVersion(version);
  }
  return copies;
}

export function buildDuplicateWords(words: readonly ThemeWord[]): ThemeWord[] {
  return words.map((item) => ({
    word: item.word,
    versions: copyVersions(item.versions, ({ answer, wrongAnswers }) => ({
      answer,
      wrongAnswers: [...wrongAnswers],
    })),
  }));
}

export function buildDuplicateSentenceRounds(
  sentenceRounds: readonly ThemeSentenceRound[]
): ThemeSentenceRound[] {
  return sentenceRounds.map((item) => ({
    englishPrompt: item.englishPrompt,
    versions: copyVersions(item.versions, (version) => ({
      targetSentence: version.targetSentence,
      wordMeanings: [...version.wordMeanings],
      freeWordPositions: [...version.freeWordPositions],
      distractors: [...version.distractors],
    })),
  }));
}
