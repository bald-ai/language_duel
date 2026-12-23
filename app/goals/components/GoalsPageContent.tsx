"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import type { BossType } from "@/lib/limitedLives";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { ThemedPage } from "@/app/components/ThemedPage";
import { BackButton } from "@/app/components/BackButton";
import { BackIconButton } from "@/app/components/BackIconButton";
import { GoalThemeList } from "./GoalThemeList";
import { LockButton } from "./LockButton";
import { DeleteGoalButton } from "./DeleteGoalButton";
import { GoalSwitcher } from "./GoalSwitcher";
import { GoalBossProgressPanel } from "./GoalBossProgressPanel";
import { GoalCreationPanel } from "./GoalCreationPanel";
import { GoalParticipantsPanel } from "./GoalParticipantsPanel";
import { GoalPracticeModalHost } from "./GoalPracticeModalHost";
import { GoalPracticePanel } from "./GoalPracticePanel";
import { GoalTimingPanel } from "./GoalTimingPanel";
import { MAX_THEMES_PER_GOAL, MIN_THEMES_TO_LOCK_GOAL } from "../constants";
import { useGoalsPageModel } from "../hooks/useGoalsPageModel";

const GoalThemeSelector = dynamic(
  () => import("./GoalThemeSelector").then((mod) => mod.GoalThemeSelector)
);

export function GoalsPageContent() {
  const colors = useAppearanceColors();
  const router = useRouter();
  const model = useGoalsPageModel();

  if (model.isLoading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ backgroundColor: colors.background.DEFAULT }}
      >
        <div style={{ color: colors.text.muted }} className="text-lg">
          Loading...
        </div>
      </div>
    );
  }

  const { selectedGoal, showCreationFlow } = model;

  return (
    <ThemedPage className="px-4 py-6">
      <div className="w-full max-w-[29rem] mx-auto space-y-6 relative z-10">
        <header className="relative flex items-center mb-8">
          <BackIconButton
            onClick={() => router.push("/")}
            className="absolute left-0"
            dataTestId="goals-back"
          />
          <h1
            className="w-full text-center text-2xl font-bold uppercase tracking-wide"
            style={{ color: colors.text.DEFAULT }}
          >
            Weekly Goals
          </h1>
        </header>

        <GoalSelectionControls model={model} />

        {selectedGoal && !showCreationFlow && (
          <SelectedGoalDetails model={model} selectedGoal={selectedGoal} />
        )}

        <GoalModals model={model} />

        <BackButton onClick={() => router.push("/")} label="Back to Menu" dataTestId="goals-back-menu" />
      </div>
    </ThemedPage>
  );
}

type GoalsPageModel = Extract<ReturnType<typeof useGoalsPageModel>, { isLoading: false }>;
type GoalDetailsProps = { model: GoalsPageModel; selectedGoal: NonNullable<GoalsPageModel["selectedGoal"]> };

function GoalSelectionControls({ model }: { model: GoalsPageModel }) {
  return (
    <>
      {model.hasGoals && (
        <GoalSwitcher
          goals={model.allGoals}
          selectedId={model.selectedGoalId}
          onSelect={model.selectGoal}
          onCreateNew={model.showCreateGoal}
        />
      )}

      {(!model.hasGoals || model.showCreationFlow) && (
        <GoalCreationPanel
          availableFriends={model.availableFriends}
          creationMode={model.creationMode}
          selectedPartnerId={model.selectedPartnerId}
          isCreating={model.isCreating}
          showCancel={model.showCreationFlow}
          onCreationModeChange={model.setCreationMode}
          onPartnerSelect={model.setSelectedPartnerId}
          onCancel={model.hideCreateGoal}
          onCreate={model.handleCreateGoal}
        />
      )}
    </>
  );
}

function SelectedGoalDetails({ model, selectedGoal }: GoalDetailsProps) {
  const colors = useAppearanceColors();
  const router = useRouter();
  const isWaitingForPartner =
    model.isDraft && selectedGoal.mode === "shared" && model.viewerLocked && !model.partnerLocked;
  const openBoss = (bossType: BossType) => router.push(`/boss/${selectedGoal.goal._id}/${bossType}`);

  return (
    <>
      <GoalParticipantsPanel
        selectedGoal={selectedGoal}
        startDate={model.startDate}
        endDate={model.endDate}
      />

      <GoalTimingPanel
        selectedGoal={selectedGoal}
        isSavingEndDate={model.isSavingEndDate}
        endDateInput={model.endDateInput}
        onEndDateInputChange={model.setEndDateInput}
        onSaveEndDate={model.handleSaveEndDate}
      />

      <GoalBossProgressPanel
        selectedGoal={selectedGoal}
        isDraft={model.isDraft}
        allSelectedThemesCompleted={model.allSelectedThemesCompleted}
        miniBossDisplayStatus={model.miniBossDisplayStatus}
        miniBossLabel={model.miniBossLabel}
        onStartMiniBoss={() => openBoss("mini")}
        onStartBigBoss={() => openBoss("big")}
      />

      <GoalPracticePanel
        canPracticeGoalThemes={model.hasEnoughThemesToLock}
        onPractice={model.handlePracticeGoalThemes}
      />

      <GoalThemeList
        themes={selectedGoal.goal.themes}
        mode={selectedGoal.mode}
        viewerRole={selectedGoal.viewerRole}
        isEditing={model.isDraft}
        canToggle={model.canToggleThemeCompletion}
        onToggle={model.handleToggleCompletion}
        onRemove={model.handleRemoveTheme}
      />

      {model.isDraft && <GoalDraftControls model={model} selectedGoal={selectedGoal} />}

      <DeleteGoalButton onDelete={model.handleDelete} />

      {isWaitingForPartner && (
        <GoalNotice borderColor={colors.primary.dark}>
          <p style={{ color: colors.text.muted }}>Waiting for partner to lock...</p>
        </GoalNotice>
      )}

      {model.isGracePeriod && (
        <GoalNotice borderColor={colors.status.warning.DEFAULT}>
          <p style={{ color: colors.text.DEFAULT }}>
            This goal reached its grace period before the big boss was defeated.
          </p>
          <p className="text-xs mt-1" style={{ color: colors.text.muted }}>
            You can still finish it before the 48-hour grace window ends.
          </p>
        </GoalNotice>
      )}
    </>
  );
}

function GoalNotice({ borderColor, children }: { borderColor: string; children: ReactNode }) {
  const colors = useAppearanceColors();
  return (
    <div
      className="text-center py-4 rounded-xl border-2"
      style={{ backgroundColor: colors.background.DEFAULT, borderColor }}
    >
      {children}
    </div>
  );
}

function GoalDraftControls({ model, selectedGoal }: GoalDetailsProps) {
  const colors = useAppearanceColors();
  const missingRequirement = !model.hasEnoughThemesToLock
    ? `Add at least ${MIN_THEMES_TO_LOCK_GOAL} themes before locking.`
    : !model.hasEndDate
      ? "Choose an end date before locking."
      : null;

  return (
    <>
      {model.canAddThemes ? (
        <button
          onClick={() => model.setShowThemeSelector(true)}
          className="w-full py-3 rounded-xl border-2 border-dashed text-sm font-bold uppercase tracking-wide transition-all hover:opacity-80"
          style={{
            borderColor: colors.primary.dark,
            color: colors.text.DEFAULT,
            backgroundColor: `${colors.background.elevated}CC`,
          }}
          data-testid="goals-add-theme"
        >
          + Add Theme ({selectedGoal.goal.themes.length}/{MAX_THEMES_PER_GOAL})
        </button>
      ) : (
        <p className="text-center text-sm" style={{ color: colors.text.muted }}>
          Maximum themes reached ({MAX_THEMES_PER_GOAL}/{MAX_THEMES_PER_GOAL})
        </p>
      )}

      {!model.viewerLocked && (
        <>
          <LockButton
            mode={selectedGoal.mode}
            partnerLocked={model.partnerLocked}
            onLock={model.handleLock}
          />
          {missingRequirement && (
            <p className="text-center text-sm" style={{ color: colors.text.muted }}>
              {missingRequirement}
            </p>
          )}
        </>
      )}
    </>
  );
}

function GoalModals({ model }: { model: GoalsPageModel }) {
  const { selectedGoal } = model;
  if (!selectedGoal) return null;
  const { _id: goalId, themes } = selectedGoal.goal;

  return (
    <>
      {model.showThemeSelector && (
        <GoalThemeSelector
          goalId={goalId}
          currentThemeCount={themes.length}
          onSelect={model.handleAddThemes}
          onClose={() => model.setShowThemeSelector(false)}
        />
      )}

      {model.showPracticeModal && (
        <GoalPracticeModalHost
          goalId={goalId}
          weeklyGoalPracticeThemes={model.weeklyGoalPracticeThemes}
          onContinue={model.handleContinuePractice}
          onClose={() => model.setShowPracticeModal(false)}
        />
      )}
    </>
  );
}
