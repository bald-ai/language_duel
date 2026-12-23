"use client";

import type { ReactNode } from "react";
import { ThemedPage } from "@/app/components/ThemedPage";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { LIMITED_LIVES_DUEL_MODES } from "@/lib/duelMode";
import { DuelModePicker } from "@/app/components/modals/DuelModePicker";
import { useBossLaunch } from "../../hooks/useBossLaunch";

type BossLaunchModel = ReturnType<typeof useBossLaunch>;
type BossLaunchContentProps = BossLaunchModel & {
  preview: NonNullable<BossLaunchModel["preview"]>;
};

export default function BossLaunchPage() {
  const colors = useAppearanceColors();
  const model = useBossLaunch();
  const { bossType, preview, goBack } = model;
  if (!bossType) {
    return (
      <ThemedPage className="px-4 py-6">
        <div
          className="max-w-md mx-auto rounded-2xl border-2 p-6"
          style={{
            backgroundColor: colors.background.elevated,
            borderColor: colors.status.danger.DEFAULT,
          }}
        >
          <p style={{ color: colors.text.DEFAULT }}>Unknown boss type.</p>
        </div>
      </ThemedPage>
    );
  }

  if (preview === undefined) {
    return (
      <ThemedPage className="px-4 py-6">
        <div className="max-w-md mx-auto flex items-center justify-center py-20">
          <p style={{ color: colors.text.muted }}>Loading...</p>
        </div>
      </ThemedPage>
    );
  }

  if (preview === null) {
    return (
      <ThemedPage className="px-4 py-6">
        <div className="max-w-md mx-auto space-y-4">
          <div
            className="rounded-2xl border-2 p-6 text-center"
            style={{
              backgroundColor: colors.background.elevated,
              borderColor: colors.status.danger.DEFAULT,
            }}
          >
            <p
              className="text-lg font-semibold"
              style={{ color: colors.text.DEFAULT }}
            >
              This goal is no longer available
            </p>
            <button
              onClick={goBack}
              className="mt-4 rounded-xl border-2 px-4 py-2 text-sm font-bold uppercase tracking-wide"
              style={{
                backgroundColor: colors.background.DEFAULT,
                borderColor: colors.primary.dark,
                color: colors.text.DEFAULT,
              }}
            >
              Back to Goals
            </button>
          </div>
        </div>
      </ThemedPage>
    );
  }

  return <BossLaunchContent {...model} preview={preview} />;
}

function BossLaunchContent(model: BossLaunchContentProps) {
  const colors = useAppearanceColors();
  const {
    preview,
    goBack,
    bossFraming,
    bossTitle,
    isSoloGoal,
    selectedBossStatus,
  } = model;

  return (
    <ThemedPage className="px-4 py-6">
      <div className="max-w-md mx-auto space-y-4">
        <button
          onClick={goBack}
          className="rounded-xl border-2 px-4 py-2 text-sm font-bold uppercase tracking-wide"
          style={{
            backgroundColor: colors.background.elevated,
            borderColor: colors.primary.dark,
            color: colors.text.DEFAULT,
          }}
        >
          Back to Goals
        </button>

        <section
          className="rounded-3xl border-2 p-6 space-y-4"
          style={{
            backgroundColor: colors.background.elevated,
            borderColor: colors.primary.dark,
            boxShadow: `0 20px 50px ${colors.primary.glow}`,
          }}
        >
          <div className="space-y-2">
            <p
              className="text-xs uppercase tracking-[0.25em]"
              style={{ color: colors.text.muted }}
            >
              {bossFraming}
            </p>
            <h1
              className="text-3xl font-bold"
              style={{ color: colors.text.DEFAULT }}
            >
              {bossTitle}
            </h1>
            <p className="text-sm" style={{ color: colors.text.muted }}>
              {isSoloGoal
                ? "Launch a solo boss run."
                : "Launch a shared multi-theme boss duel, or warm up with solo practice first."}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <BossStat label="Themes">{preview.themeCount}</BossStat>
            <BossStat label="Items">{preview.itemCount}</BossStat>
            <BossStat label="Lives">{preview.livesTotal}</BossStat>
            <BossStat label="Status" valueClassName="text-lg">
              {selectedBossStatus === "ready"
                ? "Ready to start"
                : selectedBossStatus === "defeated"
                  ? "Already defeated"
                  : "Still unavailable"}
            </BossStat>
          </div>

          <BossLaunchActions {...model} />
        </section>
      </div>
    </ThemedPage>
  );
}

function BossStat({ label, valueClassName = "text-xl", children }: { label: string; valueClassName?: string; children: ReactNode }) {
  const colors = useAppearanceColors();
  return (
    <div
      className="rounded-2xl border-2 p-4"
      style={{ backgroundColor: colors.background.DEFAULT, borderColor: colors.primary.dark }}
    >
      <p className="text-xs uppercase tracking-wide" style={{ color: colors.text.muted }}>
        {label}
      </p>
      <p className={`${valueClassName} font-semibold`} style={{ color: colors.text.DEFAULT }}>
        {children}
      </p>
    </div>
  );
}

function BossLaunchActions({
  isSoloGoal,
  selectedMode,
  setSelectedMode,
  handleChallengePartner,
  canStart,
  isStartingDuel,
  handlePracticeSolo,
  isStartingPractice,
}: BossLaunchModel) {
  const colors = useAppearanceColors();
  return (
    <div className="space-y-3">
      {!isSoloGoal && (
        <>
          <DuelModePicker
            selectedMode={selectedMode}
            onSelectMode={setSelectedMode}
            dataTestIdPrefix="boss-mode"
            allowedModes={LIMITED_LIVES_DUEL_MODES}
          />

          <button
            onClick={() => void handleChallengePartner()}
            disabled={!canStart || isStartingDuel}
            className="w-full rounded-2xl py-3 px-4 text-sm font-bold uppercase tracking-wide disabled:opacity-60"
            style={{
              backgroundColor: colors.cta.DEFAULT,
              color: colors.text.DEFAULT,
              boxShadow: `0 16px 35px ${colors.cta.glow}`,
            }}
            data-testid="boss-challenge-partner"
          >
            {isStartingDuel ? "Sending Invite..." : "Challenge Partner"}
          </button>
        </>
      )}

      <button
        onClick={() => void handlePracticeSolo()}
        disabled={!canStart || isStartingPractice}
        className="w-full rounded-2xl border-2 py-3 px-4 text-sm font-bold uppercase tracking-wide disabled:opacity-60"
        style={{
          backgroundColor: colors.background.DEFAULT,
          borderColor: colors.primary.dark,
          color: colors.text.DEFAULT,
        }}
        data-testid="boss-practice-solo"
      >
        {isStartingPractice ? "Preparing Practice..." : "Practice Solo"}
      </button>
    </div>
  );
}
