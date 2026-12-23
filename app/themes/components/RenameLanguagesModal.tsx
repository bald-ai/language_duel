"use client";

import { ModalShell } from "@/app/components/modals/ModalShell";
import { cssVarColors as colors } from "@/app/components/themeCssVars";
import { formatLanguageNames, type LearningLanguage } from "@/lib/languages";
import {
  getThemeActionButtonStyle,
  getThemeOutlineButtonStyle,
  themeActionButtonClassName,
  themeOutlineButtonClassName,
} from "./themeStyles";

interface RenameLanguagesModalProps {
  /** Languages the reworded items are also written in. Empty means closed. */
  languages: readonly LearningLanguage[];
  itemLabel: "words" | "sentences";
  onSave: (keepOtherLanguages: boolean) => void;
  onCancel: () => void;
}

/**
 * Asked at save when English text changed on items other languages use too.
 * Only the person editing knows whether it was a typo or a new meaning.
 */
export function RenameLanguagesModal({
  languages,
  itemLabel,
  onSave,
  onCancel,
}: RenameLanguagesModalProps) {
  if (languages.length === 0) return null;
  const names = formatLanguageNames(languages);

  return (
    <ModalShell title="Keep the other languages?" dataTestId="theme-rename-languages-modal">
      <p className="mb-5 text-center text-sm" style={{ color: colors.text.DEFAULT }}>
        You changed the English of {itemLabel} that are also written in {names}. Keep {names} if the
        meaning is the same. Remove it if the {itemLabel} now mean something else, and write it again
        later.
      </p>
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={() => onSave(true)}
          className={themeActionButtonClassName}
          style={getThemeActionButtonStyle("primary", colors)}
          data-testid="theme-rename-keep"
        >
          Same meaning, keep
        </button>
        <button
          type="button"
          onClick={() => onSave(false)}
          className={themeActionButtonClassName}
          style={getThemeActionButtonStyle("danger", colors)}
          data-testid="theme-rename-remove"
        >
          New meaning, remove
        </button>
        <button
          type="button"
          onClick={onCancel}
          className={themeOutlineButtonClassName}
          style={getThemeOutlineButtonStyle(colors)}
          data-testid="theme-rename-cancel"
        >
          Go back
        </button>
      </div>
    </ModalShell>
  );
}
