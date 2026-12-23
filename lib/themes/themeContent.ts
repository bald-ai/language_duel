/**
 * Helpers for narrowing a theme document by its `contentType` discriminator.
 * Themes can carry word content (`words`) or sentence content (`sentenceRounds`)
 * but not both. `contentType` is the source of truth and is required everywhere;
 * the unused content field is omitted on persist.
 */

import { getThemeItems, type ThemeItems } from "./languageVersions";
import type { ThemeContentType } from "./sentenceTypes";

export function isSentenceTheme<T extends { contentType: ThemeContentType }>(
  theme: T
): theme is T & { contentType: "sentence" } {
  return theme.contentType === "sentence";
}

export function isWordTheme<T extends { contentType: ThemeContentType }>(
  theme: T
): theme is T & { contentType: "word" } {
  return theme.contentType === "word";
}

/** Total play item count for a theme (words or sentence rounds). */
export function getThemeItemCount(theme: ThemeItems): number {
  return getThemeItems(theme).length;
}
