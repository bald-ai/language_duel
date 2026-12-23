"use client";

import {
  LEARNING_LANGUAGE_CONFIG,
  LEARNING_LANGUAGES,
  type LearningLanguage,
} from "@/lib/languages";
import { cssVarColors as colors } from "./themeCssVars";

interface LanguagePickerProps {
  /** Shown above the buttons and read out as the group's name. */
  label: string;
  value: LearningLanguage;
  onChange: (language: LearningLanguage) => void;
  /** Languages that cannot be picked right now. */
  disabledLanguages?: readonly LearningLanguage[];
  disabled?: boolean;
  /** Each button is `${testIdPrefix}-${language}`. */
  testIdPrefix: string;
}

/** Row of language buttons: Spanish, French, German. */
export function LanguagePicker({
  label,
  value,
  onChange,
  disabledLanguages = [],
  disabled = false,
  testIdPrefix,
}: LanguagePickerProps) {
  return (
    <div role="group" aria-label={label}>
      <p
        className="mb-1.5 truncate text-[11px] font-bold uppercase tracking-wider"
        style={{ color: colors.text.muted }}
        title={label}
      >
        {label}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {LEARNING_LANGUAGES.map((language) => {
          const isSelected = language === value;
          return (
            <button
              key={language}
              type="button"
              onClick={() => {
                if (!isSelected) onChange(language);
              }}
              disabled={disabled || disabledLanguages.includes(language)}
              aria-pressed={isSelected}
              className="min-h-11 rounded-xl border-2 px-2 py-2 text-sm font-bold transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
              style={{
                backgroundColor: isSelected
                  ? `color-mix(in srgb, ${colors.primary.DEFAULT} 18%, ${colors.background.DEFAULT})`
                  : colors.background.DEFAULT,
                borderColor: isSelected
                  ? colors.primary.DEFAULT
                  : `color-mix(in srgb, ${colors.text.muted} 25%, transparent)`,
                color: colors.text.DEFAULT,
              }}
              data-testid={`${testIdPrefix}-${language}`}
            >
              {LEARNING_LANGUAGE_CONFIG[language].name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
