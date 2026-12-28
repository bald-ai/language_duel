"use client";

import type { Id } from "@/convex/_generated/dataModel";
import { LanguagePicker } from "@/app/components/LanguagePicker";
import type { LearningLanguage } from "@/lib/languages";
import { ThemeSelector } from "./ThemeSelector";
import { keepReadyThemeIds } from "./themeLanguages";
import type { ModalTheme } from "./types";

/** The half of an own-words duel one player brings. */
export interface OwnWordsPick {
  language: LearningLanguage;
  themeIds: Id<"themes">[];
}

interface OwnWordsPickerProps {
  themes: ModalTheme[] | undefined;
  value: OwnWordsPick;
  onChange: (pick: OwnWordsPick) => void;
  onNavigateToThemes: () => void;
  testIdPrefix: string;
}

/** Pick a language and themes for yourself. Only your language has to be ready. */
export function OwnWordsPicker({
  themes,
  value,
  onChange,
  onNavigateToThemes,
  testIdPrefix,
}: OwnWordsPickerProps) {
  const setThemeIds = (themeIds: Id<"themes">[]) => onChange({ ...value, themeIds });
  return (
    <div className="space-y-4">
      <LanguagePicker
        label="You answer in"
        value={value.language}
        onChange={(language) =>
          onChange({ language, themeIds: keepReadyThemeIds(themes, value.themeIds, [language]) })
        }
        testIdPrefix={`${testIdPrefix}-language`}
      />
      <ThemeSelector
        compact
        scrollsWithParent
        themes={themes}
        requiredLanguages={[value.language]}
        selectedThemeIds={value.themeIds}
        draftThemeIds={value.themeIds}
        onDraftThemeIdsChange={setThemeIds}
        onConfirmSelection={setThemeIds}
        onCreateTheme={onNavigateToThemes}
        hideConfirmButton
        itemTestIdPrefix={`${testIdPrefix}-theme`}
      />
    </div>
  );
}

export function getPickedThemes(themes: ModalTheme[] | undefined, pick: OwnWordsPick): ModalTheme[] {
  return (themes ?? []).filter((theme) => pick.themeIds.includes(theme._id));
}
