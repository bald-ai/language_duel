"use client";

import { cssVarColors as colors } from "@/app/components/themeCssVars";
import { MAX_ADD_LANGUAGE_ITEM_COUNT } from "@/lib/generate/constants";
import { getLanguageName, type LearningLanguage } from "@/lib/languages";
import type { ThemeLanguageProgress } from "../lib/themeLanguages";

export interface ThemeLanguageBarProps {
  /** The language open in the editor. */
  language: LearningLanguage;
  /** Null while the theme is an unsaved draft in one language. */
  progress: ThemeLanguageProgress[] | null;
  hasUnsavedChanges: boolean;
  canEdit: boolean;
  itemLabel: "words" | "sentences";
  onSelectLanguage: (language: LearningLanguage) => void;
  /** English prompts of the items still to be written in the open language. */
  missingPrompts: string[];
  isAddingLanguage: boolean;
  addLanguageError: string | null;
  creditsPerBatch: number;
  onAddNextBatch: () => void;
}

function getTabLabel({ language, writtenCount, itemCount }: ThemeLanguageProgress): string {
  const name = getLanguageName(language);
  if (writtenCount === 0) return `+ ${name}`;
  return writtenCount === itemCount ? name : `${name} ${writtenCount}/${itemCount}`;
}

/**
 * Which language of the theme is being edited, and what is still missing from
 * it. Everyone who plays the theme shares its items, each in their own language.
 */
export function ThemeLanguageBar({
  language,
  progress,
  hasUnsavedChanges,
  canEdit,
  itemLabel,
  onSelectLanguage,
  missingPrompts,
  isAddingLanguage,
  addLanguageError,
  creditsPerBatch,
  onAddNextBatch,
}: ThemeLanguageBarProps) {
  if (!progress) {
    return (
      <p
        className="mb-3 rounded-xl px-3 py-2 text-center text-xs"
        style={{ backgroundColor: colors.background.elevated, color: colors.text.muted }}
        data-testid="theme-language-draft-note"
      >
        This theme starts in {getLanguageName(language)}. Save it to add more languages.
      </p>
    );
  }

  const missingCount = missingPrompts.length;
  const itemCount = progress[0].itemCount;
  const batchSize = Math.min(missingCount, MAX_ADD_LANGUAGE_ITEM_COUNT);
  return (
    <div className="mb-3 space-y-2" data-testid="theme-language-bar">
      <div role="group" aria-label="Theme language" className="grid grid-cols-3 gap-2">
        {progress.map((entry) => {
          const isOpen = entry.language === language;
          const isUnavailable = entry.writtenCount === 0 && !canEdit;
          return (
            <button
              key={entry.language}
              type="button"
              onClick={() => onSelectLanguage(entry.language)}
              disabled={!isOpen && (hasUnsavedChanges || isAddingLanguage || isUnavailable)}
              aria-pressed={isOpen}
              className="min-h-10 rounded-xl border-2 px-1.5 py-1.5 text-xs font-bold transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
              style={{
                backgroundColor: isOpen
                  ? `color-mix(in srgb, ${colors.primary.DEFAULT} 18%, ${colors.background.elevated})`
                  : colors.background.elevated,
                borderColor: isOpen ? colors.primary.DEFAULT : colors.primary.dark,
                color: colors.text.DEFAULT,
              }}
              data-testid={`theme-language-${entry.language}`}
            >
              {getTabLabel(entry)}
            </button>
          );
        })}
      </div>

      {!canEdit && progress.some((entry) => entry.writtenCount < entry.itemCount) && (
        <p
          className="rounded-xl px-3 py-2 text-center text-xs"
          style={{ backgroundColor: colors.background.elevated, color: colors.text.muted }}
          data-testid="theme-language-read-only-note"
        >
          Need another language? Ask the owner to add it, or duplicate this theme in the list and add
          it to your copy.
        </p>
      )}

      {hasUnsavedChanges && (
        <p
          className="rounded-xl px-3 py-2 text-center text-xs"
          style={{ backgroundColor: colors.background.elevated, color: colors.text.muted }}
        >
          Save to switch language.
        </p>
      )}

      {missingCount > 0 && (
        <div
          className="rounded-xl border-2 p-3 text-center"
          style={{
            backgroundColor: colors.background.elevated,
            borderColor: colors.status.warning.DEFAULT,
          }}
          data-testid="theme-language-gap"
        >
          <p className="text-sm" style={{ color: colors.text.DEFAULT }}>
            {getLanguageName(language)} is missing for {missingCount} of {itemCount} {itemLabel}, so
            nobody can play this theme in it yet.
          </p>
          <p
            className="mt-1 line-clamp-3 text-xs"
            style={{ color: colors.text.muted }}
            data-testid="theme-language-missing"
          >
            {missingPrompts.join(" · ")}
          </p>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={onAddNextBatch}
                disabled={isAddingLanguage}
                className="mt-2 min-h-10 rounded-xl px-4 py-2 text-sm font-bold transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                style={{ backgroundColor: colors.cta.DEFAULT, color: "#ffffff" }}
                data-testid="theme-language-add-batch"
              >
                {isAddingLanguage
                  ? "Writing..."
                  : `Write ${batchSize === missingCount ? "" : `the next ${batchSize} `}with AI (${creditsPerBatch} credits)`}
              </button>
              <p className="mt-2 text-xs" style={{ color: colors.text.muted }}>
                Check the result here, then save.
              </p>
            </>
          )}
          {addLanguageError && (
            <p
              className="mt-2 text-xs font-semibold"
              style={{ color: colors.status.danger.DEFAULT }}
              role="alert"
              data-testid="theme-language-add-error"
            >
              {addLanguageError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
