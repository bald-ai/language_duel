import type { Id } from "@/convex/_generated/dataModel";
import { formatLanguageNames, type LearningLanguage } from "@/lib/languages";
import type { ModalTheme } from "./types";

function getMissingLanguages(
  theme: ModalTheme,
  requiredLanguages: readonly LearningLanguage[]
): LearningLanguage[] {
  return Array.from(new Set(requiredLanguages)).filter(
    (language) => !theme.readyLanguages.includes(language)
  );
}

/** "Needs French" for a theme that cannot be picked yet, or null when it can. */
export function getMissingLanguagesNote(
  theme: ModalTheme,
  requiredLanguages: readonly LearningLanguage[]
): string | null {
  const missing = getMissingLanguages(theme, requiredLanguages);
  return missing.length > 0 ? `Needs ${formatLanguageNames(missing)}` : null;
}

/**
 * What to tell a player who has themes but cannot pick any of them, as when
 * their friend is the first to learn another language. Null when one can be picked.
 */
export function getNoReadyThemeNote(
  themes: readonly ModalTheme[],
  requiredLanguages: readonly LearningLanguage[]
): string | null {
  if (themes.some((theme) => getMissingLanguages(theme, requiredLanguages).length === 0)) return null;
  const languages = formatLanguageNames(Array.from(new Set(requiredLanguages)));
  return `No theme here can be played in ${languages} yet. Open one in Manage Themes and add the language it needs.`;
}

/** Drops the picked themes that cannot be played in every required language. */
export function keepReadyThemeIds(
  themes: ModalTheme[] | undefined,
  themeIds: Id<"themes">[],
  requiredLanguages: readonly LearningLanguage[]
): Id<"themes">[] {
  return themeIds.filter((themeId) => {
    const theme = themes?.find((candidate) => candidate._id === themeId);
    return theme !== undefined && getMissingLanguages(theme, requiredLanguages).length === 0;
  });
}
