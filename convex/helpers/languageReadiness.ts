import { ConvexError } from "convex/values";
import { getLanguagesInPlay, type PlayerLanguages } from "../../lib/duel/decks";
import { getLanguageName, type LearningLanguage } from "../../lib/languages";
import { isThemeReadyForLanguage, type ThemeItems } from "../../lib/themes/languageVersions";

type NamedTheme = { name: string } & ThemeItems;

/** Refuse to start anything on a theme that still misses a language. */
export function requireThemesReadyForLanguage(
  themes: readonly NamedTheme[],
  language: LearningLanguage
): void {
  const unready = themes.find((theme) => !isThemeReadyForLanguage(theme, language));
  if (!unready) return;
  throw new ConvexError({
    code: "LANGUAGE_NOT_READY",
    message: `"${unready.name}" is not in ${getLanguageName(language)} yet. Add ${getLanguageName(language)} to the theme first.`,
  });
}

/** The same check for both players of a duel. */
export function requireThemesReadyForLanguages(
  themes: readonly NamedTheme[],
  languages: PlayerLanguages
): void {
  for (const language of getLanguagesInPlay(languages)) {
    requireThemesReadyForLanguage(themes, language);
  }
}
