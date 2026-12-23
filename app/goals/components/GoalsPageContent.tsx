"use client";

import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { ThemedPage } from "@/app/components/ThemedPage";
import { BackButton } from "@/app/components/BackButton";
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
import { LanguagePicker } from "@/app/components/LanguagePicker";
import { MAX_THEMES_PER_GOAL, MIN_THEMES_TO_LOCK_GOAL } from "../constants";
import { useGoalsPageModel } from "../hooks/useGoalsPageModel";

const GoalThemeSelector = dynamic(
  () => import("./GoalThemeSelector").then((mod) => mod.GoalThemeSelector),
  { loading: () => null }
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
          <button
            onClick={() => router.push("/")}
            className="absolute left-0 p-2 rounded-lg border-2 transition-colors hover:opacity-80"
            style={{
              backgroundColor: colors.background.elevated,
              borderColor: colors.primary.dark,
            }}
            data-testid="goals-back"
          >
            <svg
              className="w-6 h-6"
              fill="none"
              stroke={colors.text.muted}
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>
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

function GoalThemeControls({ model, selectedGoal }: GoalDetailsProps) {
  const { canAddThemes, isDraft, setShowThemeSelector } = model;
  const colors = useAppearanceColors();
  return (
<>
            {canAddThemes && (
              <button
                onClick={() => setShowThemeSelector(true)}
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
            )}

            {isDraft && selectedGoal.goal.themes.length >= MAX_THEMES_PER_GOAL && (
              <p
                className="text-center text-sm"
                style={{ color: colors.text.muted }}
              >
                Maximum themes reached ({MAX_THEMES_PER_GOAL}/{MAX_THEMES_PER_GOAL})
              </p>
            )}

</>
  );
}

function GoalLockRequirements({ model }: { model: GoalsPageModel }) {
  const { hasEndDate, hasEnoughThemesToLock, languageGaps } = model;
  const colors = useAppearanceColors();
  return (
<>
                {(!hasEnoughThemesToLock || !hasEndDate || languageGaps.length > 0) && (
                  <p
                    className="rounded-xl px-3 py-2 text-center text-sm"
                    style={{ backgroundColor: colors.background.elevated, color: colors.text.muted }}
                  >
                    {!hasEnoughThemesToLock
                      ? `Add at least ${MIN_THEMES_TO_LOCK_GOAL} themes before locking.`
                      : languageGaps.length > 0
                        ? "Write the missing languages in Manage Themes before locking."
                        : "Choose an end date before locking."}
                  </p>
                )}</>
  );
}

function GoalLockControls({ model, selectedGoal }: GoalDetailsProps) {
  const { handleLock, isDraft, partnerLocked, viewerLocked } = model;
  return (
<>
            {isDraft && !viewerLocked && (
              <>
                <LockButton
                  mode={selectedGoal.mode}
                  partnerLocked={partnerLocked}
                  onLock={handleLock}
                />
                <GoalLockRequirements model={model} />
              </>
            )}

</>
  );
}

function GoalPartnerWait({ model, selectedGoal }: GoalDetailsProps) {
  const { isDraft, partnerLocked, viewerLocked } = model;
  const colors = useAppearanceColors();
  return (
<>
            {isDraft && selectedGoal.mode === "shared" && viewerLocked && !partnerLocked && (
              <div
                className="text-center py-4 rounded-xl border-2"
                style={{
                  backgroundColor: colors.background.DEFAULT,
                  borderColor: colors.primary.dark,
                }}
              >
                <p style={{ color: colors.text.muted }}>
                  Waiting for partner to lock...
                </p>
              </div>
            )}
</>
  );
}

function SelectedGoalDetails({ model, selectedGoal }: GoalDetailsProps) {
  const { allSelectedThemesCompleted, canEditEndDate, canPracticeGoalThemes, canToggleThemeCompletion, deleteAt, draftExpiresAt, endDate, endDateInput, formattedDraftCountdown, formattedGraceCountdown, handleDelete, handlePracticeGoalThemes, handleRemoveTheme, handleSaveEndDate, handleSetGoalLanguage, handleToggleCompletion, isDraft, isGracePeriod, isSavingEndDate, languageGaps, miniBossDisplayStatus, miniBossLabel, setEndDateInput, startDate, viewerLocked } = model;
  const colors = useAppearanceColors();
  const router = useRouter();
  return (
          <>
            <GoalParticipantsPanel
              selectedGoal={selectedGoal}
              startDate={startDate}
              endDate={endDate}
            />

            {isDraft && !viewerLocked && (
              <section
                className="rounded-2xl border-2 p-4"
                style={{
                  backgroundColor: colors.background.elevated,
                  borderColor: colors.primary.dark,
                }}
              >
                <LanguagePicker
                  label="You learn this goal in"
                  value={selectedGoal.viewerLanguage}
                  onChange={(language) => void handleSetGoalLanguage(language)}
                  testIdPrefix="goal-language"
                />
              </section>
            )}

            <GoalTimingPanel
              selectedGoal={selectedGoal}
              isDraft={isDraft}
              isGracePeriod={isGracePeriod}
              canEditEndDate={canEditEndDate}
              isSavingEndDate={isSavingEndDate}
              deleteAt={deleteAt}
              draftExpiresAt={draftExpiresAt}
              endDateInput={endDateInput}
              formattedDraftCountdown={formattedDraftCountdown}
              formattedGraceCountdown={formattedGraceCountdown}
              onEndDateInputChange={setEndDateInput}
              onSaveEndDate={handleSaveEndDate}
            />

            <GoalBossProgressPanel
              selectedGoal={selectedGoal}
              isDraft={isDraft}
              allSelectedThemesCompleted={allSelectedThemesCompleted}
              miniBossDisplayStatus={miniBossDisplayStatus}
              miniBossLabel={miniBossLabel}
              onStartMiniBoss={() => {
                if (!allSelectedThemesCompleted && selectedGoal.miniBossStatus === "ready") {
                  router.push(`/boss/${selectedGoal.goal._id}/mini`);
                }
              }}
              onStartBigBoss={() => {
                if (selectedGoal.bigBossStatus === "ready") {
                  router.push(`/boss/${selectedGoal.goal._id}/big`);
                }
              }}
            />

            <GoalPracticePanel
              canPracticeGoalThemes={canPracticeGoalThemes}
              onPractice={handlePracticeGoalThemes}
            />

            <GoalThemeList
              themes={selectedGoal.goal.themes}
              languageGaps={languageGaps}
              mode={selectedGoal.mode}
              viewerRole={selectedGoal.viewerRole}
              isEditing={isDraft}
              canToggle={canToggleThemeCompletion}
              onToggle={handleToggleCompletion}
              onRemove={handleRemoveTheme}
            />

            <GoalThemeControls model={model} selectedGoal={selectedGoal} />

            <GoalLockControls model={model} selectedGoal={selectedGoal} />

            <DeleteGoalButton onDelete={handleDelete} />

            <GoalPartnerWait model={model} selectedGoal={selectedGoal} />

            {isGracePeriod && (
              <div
                className="text-center py-4 rounded-xl border-2"
                style={{
                  backgroundColor: colors.background.DEFAULT,
                  borderColor: colors.status.warning.DEFAULT,
                }}
              >
                <p style={{ color: colors.text.DEFAULT }}>
                  This goal reached its grace period before the big boss was defeated.
                </p>
                <p className="text-xs mt-1" style={{ color: colors.text.muted }}>
                  You can still finish it before the 48-hour grace window ends.
                </p>
              </div>
            )}
          </>
  );
}

function GoalModals({ model }: { model: GoalsPageModel }) {
  const { handleAddThemes, handleContinuePractice, selectedGoal, setShowPracticeModal, setShowThemeSelector, showPracticeModal, showThemeSelector, weeklyGoalPracticeThemes } = model;
  return (
<>
        {showThemeSelector && selectedGoal?.goal && (
          <GoalThemeSelector
            goalId={selectedGoal.goal._id}
            currentThemeCount={selectedGoal.goal.themes.length}
            onSelect={handleAddThemes}
            onClose={() => setShowThemeSelector(false)}
          />
        )}

        {showPracticeModal && selectedGoal?.goal && (
          <GoalPracticeModalHost
            goalId={selectedGoal.goal._id}
            weeklyGoalPracticeThemes={weeklyGoalPracticeThemes}
            onContinue={handleContinuePractice}
            onClose={() => setShowPracticeModal(false)}
          />
        )}
</>
  );
}

function GoalSelectionControls({ model }: { model: GoalsPageModel }) {
  const { allGoals, availableFriends, creationMode, handleCreateGoal, hasGoals, hideCreateGoal, isCreating, selectedGoalId, selectedPartnerId, selectGoal, setCreationMode, setSelectedPartnerId, showCreateGoal, showCreationFlow } = model;
  return (
<>
        {hasGoals && (
          <GoalSwitcher
            goals={allGoals}
            selectedId={selectedGoalId}
            onSelect={selectGoal}
            onCreateNew={showCreateGoal}
          />
        )}

        {(!hasGoals || showCreationFlow) && (
          <GoalCreationPanel
            availableFriends={availableFriends}
            creationMode={creationMode}
            selectedPartnerId={selectedPartnerId}
            isCreating={isCreating}
            showCancel={showCreationFlow}
            onCreationModeChange={setCreationMode}
            onPartnerSelect={setSelectedPartnerId}
            onCancel={hideCreateGoal}
            onCreate={handleCreateGoal}
          />
        )}
</>
  );
}
