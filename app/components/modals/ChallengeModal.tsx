"use client";

import { useSyncExternalStore } from "react";
import type { CSSProperties, ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Id } from "@/convex/_generated/dataModel";
import type { DuelDifficultyPreset } from "@/lib/difficultyUtils";
import type { DuelMode } from "@/lib/duelMode";
import { DuelModePicker } from "./DuelModePicker";
import { ThemeSelector } from "./ThemeSelector";
import { LanguagePicker } from "@/app/components/LanguagePicker";
import { getLanguageName, type LearningLanguage } from "@/lib/languages";
import type { PlayerLanguages } from "@/lib/duel/decks";
import { ChallengeRespondSurface } from "./ChallengeRespondSurface";
import { OpponentSelector } from "./OpponentSelector";
import { DifficultySelector } from "./DifficultySelector";
import { BackIcon, CloseIcon, translucent, WizardProgress } from "./WizardParts";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { formatVisibleUser } from "@/lib/userDisplay";
import { DUEL_DIFFICULTY_OPTIONS, DUEL_MODE_OPTIONS } from "./challengeOptions";
import type { ThemeColors } from "@/lib/appearance";
import type { ModalTheme } from "./types";
import type {
  CreateChallengeOptions,
  LobbyUser,
  PendingChallenge,
} from "@/hooks/challengeLobby/types";

import { useChallengeWizard, type WizardStep } from "./useChallengeWizard";

const emptySubscribe = () => () => undefined;
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

interface ChallengeModalProps {
  users: LobbyUser[] | undefined;
  viewer: LobbyUser | null | undefined;
  themes: ModalTheme[] | undefined;
  pendingChallenges: PendingChallenge[] | undefined;
  isJoiningDuel: boolean;
  isCreatingChallenge: boolean;
  onAcceptChallenge: (challengeId: Id<"challenges">, language: LearningLanguage) => void;
  onDeclineChallenge: (challengeId: Id<"challenges">) => void;
  onCreateChallenge: (options: CreateChallengeOptions) => void;
  onClose: () => void;
  onNavigateToThemes: () => void;
  initialOpponentId?: Id<"users"> | null;
}

const STEP_PROMPT: Record<WizardStep, string> = {
  opponent: "Who are you playing?",
  theme: "Pick your theme(s)",
  mode: "How do you want to play?",
  difficulty: "Choose your level",
  confirm: "Review",
};

const STEP_LABEL: Record<WizardStep, string> = {
  opponent: "Opponent",
  theme: "Theme",
  mode: "Type",
  difficulty: "Level",
  confirm: "Review",
};

const stepPromptClassName =
  "mb-5 text-center text-xs font-bold uppercase tracking-widest";

export function ChallengeModal({
  users,
  viewer,
  themes,
  pendingChallenges,
  isJoiningDuel,
  isCreatingChallenge,
  onAcceptChallenge,
  onDeclineChallenge,
  onCreateChallenge,
  onClose,
  onNavigateToThemes,
  initialOpponentId,
}: ChallengeModalProps) {
  const colors = useAppearanceColors();
  const wizard = useChallengeWizard({ users, viewer, themes, initialOpponentId, onCreateChallenge,
    isJoiningDuel, isCreatingChallenge });
  const {
    selectedOpponentId, selectedOpponent, selectedThemeIds, selectedDifficulty, selectedMode,
    languages, requiredLanguages, handleSelectLanguage,
    isSelfSelected, isRelaySelected, disabledModes, steps, activeStep, isFirst, isConfirm,
    isTransitioning, handleBack, handleSelectOpponent, handleThemeIdsChange, handleSelectMode,
    handleSelectDifficulty, handleCreateChallenge, handleNext, flowClassName, primaryDisabled, primaryLabel,
  } = wizard;
  const isMounted = useSyncExternalStore(emptySubscribe, getClientSnapshot, getServerSnapshot);

  const ctaButtonStyle: CSSProperties = {
    backgroundImage: `linear-gradient(to bottom, ${colors.cta.light}, ${colors.cta.dark})`,
    color: "#ffffff",
    textShadow: "0 1px 3px rgba(0,0,0,0.35)",
    boxShadow: `0 8px 20px ${colors.cta.glow}`,
  };

  if (!isMounted) {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[70] overflow-y-auto bg-black/50"
      data-modal-shell="true"
      data-testid="duel-modal"
    >
      <div className="flex min-h-full items-center justify-center p-4">
        <div
          className="flex min-h-0 flex-col overflow-hidden rounded-[24px]"
          style={{
            width: "calc(100vw - 32px)",
            maxWidth: 448,
            height: "min(600px, calc(100dvh - 32px))",
            maxHeight: "min(90dvh, calc(100dvh - 32px))",
            backgroundColor: colors.background.elevated,
            boxShadow: `0 24px 70px ${colors.primary.glow}`,
          }}
        >
          <div
            className="flex flex-shrink-0 items-center justify-between gap-2 border-b px-4 py-4"
            style={{ borderColor: translucent(colors.text.muted, 12) }}
          >
            {!isFirst ? (
              <button
                type="button"
                onClick={handleBack}
                disabled={isTransitioning}
                className="grid h-10 w-10 place-items-center rounded-full transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-45"
                style={{ color: colors.text.muted }}
                aria-label="Back"
                data-testid="duel-modal-back"
              >
                <BackIcon />
              </button>
            ) : (
              <span className="h-10 w-10" aria-hidden="true" />
            )}

            <h2
              className="title-font text-center text-[22px] font-bold leading-tight"
              style={{ color: colors.text.DEFAULT }}
            >
              {isSelfSelected ? "Solo Practice" : "Create Challenge"}
            </h2>

            <button
              type="button"
              onClick={onClose}
              disabled={isJoiningDuel || isCreatingChallenge}
              className="grid h-10 w-10 place-items-center rounded-full transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-45"
              style={{ color: colors.text.muted }}
              aria-label="Cancel"
              data-testid="duel-modal-cancel"
            >
              <CloseIcon />
            </button>
          </div>

          <div
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
            style={{ backgroundColor: translucent(colors.text.muted, 4) }}
          >
            <div
              className="flex-shrink-0 px-7 py-5"
              style={{ backgroundColor: translucent(colors.text.muted, 4) }}
            >
              <WizardProgress
                steps={steps}
                activeStep={activeStep}
                labels={STEP_LABEL}
                colors={colors}
              />
            </div>

            <div
              className={`flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-6 ${flowClassName}`}
            >
              <p className={stepPromptClassName} style={{ color: colors.text.muted }}>
                {STEP_PROMPT[activeStep]}
              </p>

              <section
                className="flex min-h-0 flex-1 flex-col"
                data-testid={`duel-modal-step-${activeStep}`}
              >
                <StepBody
                  activeStep={activeStep}
                  colors={colors}
                  users={users}
                  viewer={viewer}
                  themes={themes}
                  selectedOpponentId={selectedOpponentId}
                  selectedOpponent={selectedOpponent}
                  selectedThemeIds={selectedThemeIds}
                  languages={languages}
                  requiredLanguages={requiredLanguages}
                  selectedDifficulty={selectedDifficulty}
                  selectedMode={selectedMode}
                  isSelfSelected={isSelfSelected}
                  isRelaySelected={isRelaySelected}
                  disabledModes={disabledModes}
                  pendingChallenges={pendingChallenges}
                  isJoiningDuel={isJoiningDuel}
                  onSelectOpponent={handleSelectOpponent}
                  onThemeIdsChange={handleThemeIdsChange}
                  onSelectLanguage={handleSelectLanguage}
                  onSelectMode={handleSelectMode}
                  onSelectDifficulty={handleSelectDifficulty}
                  onAcceptChallenge={onAcceptChallenge}
                  onDeclineChallenge={onDeclineChallenge}
                  onNavigateToThemes={onNavigateToThemes}
                />
              </section>
            </div>
          </div>

          <div
            className={`flex-shrink-0 border-t p-4 ${flowClassName}`}
            style={{
              backgroundColor: colors.background.elevated,
              borderColor: translucent(colors.text.muted, 12),
            }}
          >
            <button
              type="button"
              onClick={isConfirm ? handleCreateChallenge : handleNext}
              disabled={primaryDisabled}
              className="w-full rounded-2xl px-4 py-4 text-sm font-bold uppercase tracking-widest transition hover:brightness-110 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 sm:text-base"
              style={ctaButtonStyle}
              data-testid={isConfirm ? "duel-modal-create" : "duel-modal-next"}
            >
              {primaryLabel}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

interface StepBodyArgs {
  activeStep: WizardStep;
  colors: ThemeColors;
  users: LobbyUser[] | undefined;
  viewer: LobbyUser | null | undefined;
  themes: ModalTheme[] | undefined;
  selectedOpponentId: Id<"users"> | null;
  selectedOpponent: LobbyUser | null;
  selectedThemeIds: Id<"themes">[];
  languages: PlayerLanguages;
  requiredLanguages: LearningLanguage[];
  selectedDifficulty: DuelDifficultyPreset;
  selectedMode: DuelMode;
  isSelfSelected: boolean;
  isRelaySelected: boolean;
  disabledModes?: Partial<Record<DuelMode, string>>;
  pendingChallenges: PendingChallenge[] | undefined;
  isJoiningDuel: boolean;
  onSelectOpponent: (id: Id<"users">) => void;
  onThemeIdsChange: (themeIds: Id<"themes">[]) => void;
  onSelectLanguage: (role: keyof PlayerLanguages, language: LearningLanguage) => void;
  onSelectMode: (mode: DuelMode) => void;
  onSelectDifficulty: (preset: DuelDifficultyPreset) => void;
  onAcceptChallenge: (challengeId: Id<"challenges">, language: LearningLanguage) => void;
  onDeclineChallenge: (challengeId: Id<"challenges">) => void;
  onNavigateToThemes: () => void;
}

function StepBody(args: StepBodyArgs): ReactNode {
  const {
    activeStep,
    users,
    viewer,
    themes,
    selectedOpponentId,
    selectedOpponent,
    selectedThemeIds,
    requiredLanguages,
    selectedDifficulty,
    selectedMode,
    disabledModes,
    pendingChallenges,
    isJoiningDuel,
    onSelectOpponent,
    onThemeIdsChange,
    onSelectMode,
    onSelectDifficulty,
    onAcceptChallenge,
    onDeclineChallenge,
    onNavigateToThemes,
  } = args;

  switch (activeStep) {
    case "opponent":
      return (
        <div className="flex h-full min-h-0 flex-col gap-3">
          <ChallengeRespondSurface
            pendingChallenges={pendingChallenges}
            isJoiningDuel={isJoiningDuel}
            onAcceptChallenge={onAcceptChallenge}
            onDeclineChallenge={onDeclineChallenge}
          />
          <OpponentSelector
            users={users}
            viewer={viewer}
            selectedOpponentId={selectedOpponentId}
            selectedOpponent={selectedOpponent}
            onSelect={onSelectOpponent}
          />
        </div>
      );
    case "theme":
      return (
        <div className="space-y-4">
          <PlayerLanguagePickers args={args} />
          <ThemeSelector
            compact
            scrollsWithParent
            themes={themes}
            requiredLanguages={requiredLanguages}
            selectedThemeIds={selectedThemeIds}
            draftThemeIds={selectedThemeIds}
            onDraftThemeIdsChange={onThemeIdsChange}
            onConfirmSelection={() => {}}
            onCreateTheme={onNavigateToThemes}
            hideConfirmButton
            itemTestIdPrefix="duel-modal-theme"
          />
        </div>
      );
    case "mode":
      return (
        <DuelModePicker
          selectedMode={selectedMode}
          onSelectMode={onSelectMode}
          dataTestIdPrefix="duel-modal-mode"
          disabledModes={disabledModes}
          layout="rows"
        />
      );
    case "difficulty":
      return (
        <DifficultySelector
          selectedDifficulty={selectedDifficulty}
          onSelect={onSelectDifficulty}
        />
      );
    case "confirm":
      return <ReviewSummary args={args} />;
  }
}

/** Who answers in which language. The friend can still switch theirs when accepting. */
function PlayerLanguagePickers({ args }: { args: StepBodyArgs }) {
  const { languages, isSelfSelected, selectedOpponent, onSelectLanguage } = args;
  return (
    <div className="space-y-3">
      <LanguagePicker
        label="You answer in"
        value={languages.challenger}
        onChange={(language) => onSelectLanguage("challenger", language)}
        testIdPrefix="duel-modal-my-language"
      />
      {!isSelfSelected && (
        <LanguagePicker
          label={`${formatVisibleUser(selectedOpponent, "Your friend")} answers in`}
          value={languages.opponent}
          onChange={(language) => onSelectLanguage("opponent", language)}
          testIdPrefix="duel-modal-friend-language"
        />
      )}
    </div>
  );
}

function reviewLanguageRows(
  languages: PlayerLanguages,
  isSelfSelected: boolean
): Array<{ key: string; value: string }> {
  const mine = { key: "You answer in", value: getLanguageName(languages.challenger) };
  if (isSelfSelected) return [mine];
  return [mine, { key: "They answer in", value: getLanguageName(languages.opponent) }];
}

function ReviewSummary({ args }: { args: StepBodyArgs }) {
  const {
    colors,
    themes,
    selectedThemeIds,
    languages,
    selectedDifficulty,
    selectedMode,
    selectedOpponent,
    isSelfSelected,
    isRelaySelected,
  } = args;

  const opponentLabel = reviewOpponentLabel(isSelfSelected, selectedOpponent);
  const themeLabel = reviewThemeLabel(themes, selectedThemeIds);

  const modeLabel = isSelfSelected
    ? "Practice (PvE)"
    : DUEL_MODE_OPTIONS.find((option) => option.mode === selectedMode)?.label ?? "—";

  const difficultyLabel = isRelaySelected
    ? "Per-turn (Relay)"
    : DUEL_DIFFICULTY_OPTIONS.find((option) => option.preset === selectedDifficulty)?.label ?? "—";

  const rows: Array<{ key: string; value: string }> = [
    { key: "Opponent", value: opponentLabel },
    { key: "Theme", value: themeLabel },
    ...reviewLanguageRows(languages, isSelfSelected),
    { key: "Mode", value: modeLabel },
    { key: "Difficulty", value: difficultyLabel },
  ];

  return (
    <div data-testid="duel-modal-review">
      {rows.map((row, index) => (
        <div
          key={row.key}
          className="flex items-center justify-between gap-3 py-2.5"
          style={{
            borderBottom:
              index < rows.length - 1
                ? `1px solid ${translucent(colors.primary.DEFAULT, 13)}`
                : "none",
          }}
        >
          <span
            className="text-xs uppercase tracking-wider font-semibold"
            style={{ color: colors.text.muted }}
          >
            {row.key}
          </span>
          <span
            className="min-w-0 truncate text-right text-sm font-bold"
            style={{ color: colors.text.DEFAULT }}
            title={row.value}
          >
            {row.value}
          </span>
        </div>
      ))}
    </div>
  );
}

function reviewOpponentLabel(isSelfSelected: boolean, selectedOpponent: LobbyUser | null): string {
  return isSelfSelected
    ? "Solo practice"
    : selectedOpponent
    ? formatVisibleUser(selectedOpponent, "Unknown")
    : "—";

}

function reviewThemeLabel(themes: ModalTheme[] | undefined, selectedThemeIds: Id<"themes">[]): string {
  return selectedThemeIds.length === 1
      ? themes?.find((theme) => theme._id === selectedThemeIds[0])?.name ?? "1 theme"
      : `${selectedThemeIds.length} themes`;

}
