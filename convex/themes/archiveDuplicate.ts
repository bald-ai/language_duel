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
function withoutRecordings<TVersion extends { ttsStorageId?: unknown }>(
  versions: LanguageVersions<TVersion>
): LanguageVersions<TVersion> {
  const copies: LanguageVersions<TVersion> = {};
  for (const language of LEARNING_LANGUAGES) {
    const version = versions[language];
    if (!version) continue;
    const { ttsStorageId: _ttsStorageId, ...copy } = version;
    copies[language] = copy as TVersion;
  }
  return copies;
}

export function buildDuplicateWords(words: readonly ThemeWord[]): ThemeWord[] {
  return words.map((item) => ({
    word: item.word,
    versions: withoutRecordings(item.versions),
  }));
}

export function buildDuplicateSentenceRounds(
  sentenceRounds: readonly ThemeSentenceRound[]
): ThemeSentenceRound[] {
  return sentenceRounds.map((item) => ({
    englishPrompt: item.englishPrompt,
    versions: withoutRecordings(item.versions),
  }));
}
