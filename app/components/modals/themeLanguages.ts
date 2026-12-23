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
