"use client";

import { useMemo, useState } from "react";
import type { Id } from "@/convex/_generated/dataModel";
import { ModalShell } from "./ModalShell";
import { ThemeSelector } from "./ThemeSelector";
import { ModeSelectionButton } from "./ModeSelectionButton";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { cssVarColors as colors } from "@/app/components/themeCssVars";
import {
  DEFAULT_SOLO_STUDY_DURATION,
  SOLO_TIMER_OPTIONS,
  getSoloLearnTimerLabel,
  getSoloLearnTimerTestIdSuffix,
} from "@/lib/soloLearnTimer";
import {
  actionButtonClassName,
  getCtaActionStyle,
  outlineButtonClassName,
  getOutlineButtonStyle,
} from "./modalButtonStyles";
import { LanguagePicker } from "@/app/components/LanguagePicker";
import { LEARNING_LANGUAGES, type LearningLanguage } from "@/lib/languages";
import type { SoloMode } from "@/lib/soloNavigation";
import { getMissingLanguagesNote, keepReadyThemeIds } from "./themeLanguages";
import type { ModalTheme } from "./types";

interface SoloPracticeModalProps {
  themes: ModalTheme[] | undefined;
  /** Language practiced unless the learner picks another one here. */
  initialLanguage: LearningLanguage;
  /** Weekly goals fix the language, so their practice offers no picker. */
  isLanguageFixed?: boolean;
  onContinue: (
    themeIds: Id<"themes">[],
    mode: SoloMode,
    durationSeconds: number | undefined,
    language: LearningLanguage
  ) => void;
  onClose: () => void;
  onNavigateToThemes: () => void;
  initialThemeIds?: Id<"themes">[];
  initialDraftThemeIds?: Id<"themes">[];
  initialMode?: SoloMode;
  forceThemeSelectorFirst?: boolean;
  themeSelectorNotice?: string;
  hideCreateThemeButton?: boolean;
}

const timerOptionClassName =
  "px-5 py-3 rounded-2xl border-2 text-xs sm:text-sm font-bold uppercase tracking-widest transition hover:brightness-110";

const timerOptionActiveStyle = {
  backgroundColor: colors.primary.DEFAULT,
  borderColor: colors.primary.dark,
  color: colors.text.DEFAULT,
  boxShadow: `0 12px 30px ${colors.primary.glow}`,
};

const timerOptionInactiveStyle = {
  backgroundColor: colors.background.elevated,
  borderColor: colors.primary.dark,
  color: colors.text.muted,
};

export function SoloPracticeModal({
  themes,
  initialLanguage,
  isLanguageFixed = false,
  onContinue,
  onClose,
  onNavigateToThemes,
  initialThemeIds,
  initialDraftThemeIds,
  initialMode,
  forceThemeSelectorFirst = false,
  themeSelectorNotice,
  hideCreateThemeButton = false,
}: SoloPracticeModalProps) {
  const setup = useSoloPracticeSetup({
    themes, initialLanguage, initialThemeIds, initialDraftThemeIds, initialMode, forceThemeSelectorFirst,
    onContinue,
  });
  return (
    <ModalShell title="Solo Practice">
      {setup.isThemeSelectorStep && (
        <SoloThemeSelection
          themes={themes} isLanguageFixed={isLanguageFixed} themeSelectorNotice={themeSelectorNotice}
          hideCreateThemeButton={hideCreateThemeButton} onClose={onClose}
          onNavigateToThemes={onNavigateToThemes} setup={setup}
        />
      )}
      {!setup.isThemeSelectorStep && setup.effectiveThemeIds.length > 0 && (
        <SoloModeSelection
          themes={themes} isLanguageFixed={isLanguageFixed} onClose={onClose} setup={setup}
        />
      )}
    </ModalShell>
  );
}

function useSoloPracticeSetup({
  themes, initialLanguage, initialThemeIds, initialDraftThemeIds, initialMode, forceThemeSelectorFirst, onContinue,
}: Pick<SoloPracticeModalProps, "themes" | "initialLanguage" | "initialThemeIds" | "initialDraftThemeIds" | "initialMode" | "onContinue"> & {
  forceThemeSelectorFirst: boolean;
}) {
  const resolvedInitialThemeIds = useMemo(() => {
    if (!initialThemeIds || initialThemeIds.length === 0 || !themes || themes.length === 0) {
      return [] as Id<"themes">[];
    }
    const availableThemeIds = new Set(themes.map((theme) => theme._id));
    return initialThemeIds.filter((themeId) => availableThemeIds.has(themeId));
  }, [initialThemeIds, themes]);
  const resolvedInitialDraftThemeIds = useMemo(() => {
    const requestedThemeIds = initialDraftThemeIds ?? [];
    if (requestedThemeIds.length === 0 || !themes || themes.length === 0) {
      return [] as Id<"themes">[];
    }
    const availableThemeIds = new Set(themes.map((theme) => theme._id));
    return requestedThemeIds.filter((themeId) => availableThemeIds.has(themeId));
  }, [initialDraftThemeIds, themes]);
  const [pickedLanguage, setPickedLanguage] = useState<LearningLanguage | null>(null);
  const language = pickedLanguage ?? initialLanguage;
  const [draftThemeIds, setDraftThemeIds] = useState<Id<"themes">[]>(resolvedInitialDraftThemeIds);
  const [selectedThemeIds, setSelectedThemeIds] = useState<Id<"themes">[]>([]);
  const [ignoreInitialThemes, setIgnoreInitialThemes] = useState(forceThemeSelectorFirst);
  const [selectedMode, setSelectedMode] = useState<SoloMode | null>(initialMode ?? "learn_practice");
  const [selectedDuration, setSelectedDuration] = useState(DEFAULT_SOLO_STUDY_DURATION);
  const hasConfirmedThemeSelection = selectedThemeIds.length > 0;
  const effectiveThemeIds = !ignoreInitialThemes && !forceThemeSelectorFirst && resolvedInitialThemeIds.length > 0
    ? resolvedInitialThemeIds
    : selectedThemeIds;
  const isThemeSelectorStep = forceThemeSelectorFirst
    ? !hasConfirmedThemeSelection
    : effectiveThemeIds.length === 0;

  const handleSelectLanguage = (nextLanguage: LearningLanguage) => {
    setPickedLanguage(nextLanguage);
    setDraftThemeIds(keepReadyThemeIds(themes, draftThemeIds, [nextLanguage]));
  };
  // A theme opened from a link skips the theme list, so it can still be missing
  // the language.
  const isEveryThemeReady = (candidate: LearningLanguage) =>
    keepReadyThemeIds(themes, effectiveThemeIds, [candidate]).length === effectiveThemeIds.length;

  const handleConfirmThemeSelection = (confirmedThemeIds: Id<"themes">[]) => {
    if (confirmedThemeIds.length === 0) return;
    setSelectedThemeIds(confirmedThemeIds);
    setSelectedMode("learn_practice");
  };

  const handleContinue = () => {
    if (effectiveThemeIds.length === 0 || !selectedMode || !isEveryThemeReady(language)) return;
    onContinue(
      effectiveThemeIds,
      selectedMode,
      selectedMode === "learn_practice" ? selectedDuration : undefined,
      language
    );
  };

  const handleBack = () => {
    setIgnoreInitialThemes(true);
    setDraftThemeIds([]);
    setSelectedThemeIds([]);
    setSelectedMode(null);
  };

  return {
    language, handleSelectLanguage, isEveryThemeReady,
    draftThemeIds, setDraftThemeIds, selectedThemeIds, effectiveThemeIds, isThemeSelectorStep,
    selectedMode, setSelectedMode, selectedDuration, setSelectedDuration,
    handleConfirmThemeSelection, handleContinue, handleBack,
  };
}

type SoloPracticeSetup = ReturnType<typeof useSoloPracticeSetup>;

function SoloThemeSelection({ themes, isLanguageFixed, themeSelectorNotice, hideCreateThemeButton, onClose, onNavigateToThemes, setup }:
  Pick<SoloPracticeModalProps, "themes" | "isLanguageFixed" | "themeSelectorNotice" | "hideCreateThemeButton" | "onClose" | "onNavigateToThemes"> & { setup: SoloPracticeSetup }) {
  const colors = useAppearanceColors();
  const { language, handleSelectLanguage, selectedThemeIds, draftThemeIds, setDraftThemeIds, handleConfirmThemeSelection } = setup;
  return (
    <>
      {!isLanguageFixed && (
        <div className="mb-4">
          <LanguagePicker
            label="Practice in"
            value={language}
            onChange={handleSelectLanguage}
            testIdPrefix="solo-modal-language"
          />
        </div>
      )}
      <p className="text-sm text-center mb-4" style={{ color: colors.text.muted }}>
        Select one or more themes to practice.
      </p>
      {themeSelectorNotice && (
        <div
          className="mb-4 rounded-2xl border-2 p-3 text-sm"
          style={{
            backgroundColor: colors.background.DEFAULT,
            borderColor: colors.primary.dark,
            color: colors.text.DEFAULT,
          }}
        >
          {themeSelectorNotice}
        </div>
      )}
      <div className="max-h-80 overflow-y-auto pr-3">
        <ThemeSelector
          themes={themes}
          requiredLanguages={[language]}
          selectedThemeIds={selectedThemeIds}
          onConfirmSelection={handleConfirmThemeSelection}
          onCreateTheme={onNavigateToThemes}
          draftThemeIds={draftThemeIds}
          onDraftThemeIdsChange={setDraftThemeIds}
          hideConfirmButton
          hideCreateThemeButton={hideCreateThemeButton}
        />
      </div>
      <div className="mt-4 space-y-3">
        <button
          type="button"
          onClick={() => handleConfirmThemeSelection(draftThemeIds)}
          disabled={draftThemeIds.length === 0}
          className={actionButtonClassName}
          style={getCtaActionStyle(colors)}
          data-testid="theme-selector-confirm"
        >
          Continue to Mode
        </button>
        <button
          type="button"
          onClick={onClose}
          className={outlineButtonClassName}
          style={getOutlineButtonStyle(colors)}
          data-testid="solo-modal-cancel"
        >
          Cancel
        </button>
      </div>
    </>
  );
}

function SoloModeSelection({ themes, isLanguageFixed, onClose, setup }:
  Pick<SoloPracticeModalProps, "themes" | "isLanguageFixed" | "onClose"> & { setup: SoloPracticeSetup }) {
  const colors = useAppearanceColors();
  const {
    language, handleSelectLanguage, isEveryThemeReady, effectiveThemeIds, selectedMode, setSelectedMode,
    selectedDuration, setSelectedDuration, handleContinue, handleBack,
  } = setup;
  const isLanguageReady = isEveryThemeReady(language);
  return (
    <>
      <SoloThemeSummary themes={themes} effectiveThemeIds={effectiveThemeIds} language={language} />

      {!isLanguageFixed && (
        <div className="mb-4">
          <LanguagePicker
            label="Practice in"
            value={language}
            onChange={handleSelectLanguage}
            disabledLanguages={LEARNING_LANGUAGES.filter((candidate) => !isEveryThemeReady(candidate))}
            testIdPrefix="solo-modal-language"
          />
        </div>
      )}

      <p className="text-sm text-center mb-4" style={{ color: colors.text.muted }}>
        Choose your mode.
      </p>
      <div className="space-y-3">
        <ModeSelectionButton
          selected={selectedMode === "practice_only"}
          onClick={() => setSelectedMode("practice_only")}
          title="Practice Only"
          description="Jump straight into practice"
          selectedTone="secondary"
          dataTestId="solo-modal-mode-practice"
        />
        <ModeSelectionButton
          selected={selectedMode === "learn_practice"}
          onClick={() => setSelectedMode("learn_practice")}
          title="Learn + Practice"
          description="Study first, then practice"
          selectedTone="primary"
          dataTestId="solo-modal-mode-learn-test"
        />
      </div>

      {selectedMode === "learn_practice" && (
        <div
          className="mt-4 rounded-2xl border-2 p-4 text-center"
          style={{
            backgroundColor: colors.background.DEFAULT,
            borderColor: colors.primary.dark,
          }}
        >
          <p className="text-xs uppercase tracking-widest" style={{ color: colors.text.muted }}>
            Study Time
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-3">
            {SOLO_TIMER_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setSelectedDuration(option)}
                className={timerOptionClassName}
                style={selectedDuration === option ? timerOptionActiveStyle : timerOptionInactiveStyle}
                data-testid={`solo-modal-timer-${getSoloLearnTimerTestIdSuffix(option)}`}
              >
                {getSoloLearnTimerLabel(option)}
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={handleContinue}
        disabled={!selectedMode || !isLanguageReady}
        className={`${actionButtonClassName} mt-6`}
        style={getCtaActionStyle(colors)}
        data-testid="solo-modal-continue"
      >
        {selectedMode === "practice_only" ? "Start Practice" : "Start Learning"}
      </button>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={handleBack}
          className={outlineButtonClassName}
          style={getOutlineButtonStyle(colors)}
          data-testid="solo-modal-back"
        >
          Back
        </button>
        <button
          type="button"
          onClick={onClose}
          className={outlineButtonClassName}
          style={getOutlineButtonStyle(colors)}
          data-testid="solo-modal-cancel"
        >
          Cancel
        </button>
      </div>
    </>
  );
}

function SoloThemeSummary({ themes, effectiveThemeIds, language }: {
  language: LearningLanguage;
  themes: SoloPracticeModalProps["themes"];
  effectiveThemeIds: Id<"themes">[];
}) {
  const colors = useAppearanceColors();
  const selectedThemes = themes?.filter((theme) => effectiveThemeIds.includes(theme._id)) || [];
  return (
    <div
      className="mb-4 p-3 border-2 rounded-2xl text-center"
      style={{
        backgroundColor: colors.background.DEFAULT,
        borderColor: colors.primary.dark,
      }}
    >
      <div className="text-xs uppercase tracking-widest" style={{ color: colors.text.muted }}>
        Selected {selectedThemes.length === 1 ? "Theme" : "Themes"}
      </div>
      <div
        className="text-lg font-bold truncate"
        style={{ color: colors.text.DEFAULT }}
        title={selectedThemes.map((theme) => theme.name).join(", ") || "Themes"}
      >
        {selectedThemes.length === 1
          ? selectedThemes[0].name
          : `${selectedThemes.length} themes selected`}
      </div>
      {selectedThemes.length > 0 && (
        <div className="text-xs mt-1" style={{ color: colors.text.muted }}>
          {selectedThemes.reduce((total, theme) => total + theme.itemCount, 0)} items total
        </div>
      )}
      {selectedThemes.map((theme) => {
        const missingNote = getMissingLanguagesNote(theme, [language]);
        return missingNote ? (
          <div key={theme._id} className="mt-1 text-xs" style={{ color: colors.text.muted }}>
            {theme.name}: {missingNote}
          </div>
        ) : null;
      })}
    </div>
  );
}
