"use client";

import { useState } from "react";
import { getSoloLearnTimerLabel, shouldShowSoloLearnTimer } from "@/lib/soloLearnTimer";
import type { ThemeColors } from "@/lib/appearance";
import type { SessionItem } from "@/lib/sessionItems";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { getGradientButtonStyle } from "@/app/components/gradientButtonStyle";
import { actionButtonClassName } from "@/app/components/modals/modalButtonStyles";
import { SoloPageShell } from "@/app/solo/components/SoloPageShell";
import { SoloExitButton } from "@/app/solo/components/SoloExitButton";
import { SoloHeader } from "@/app/solo/components/SoloHeader";
import type { useSoloLearnState } from "../hooks/useSoloLearnState";
import type { useSoloLearnTimer } from "../hooks/useSoloLearnTimer";
import { CONFIDENCE_COLORS } from "./ConfidenceSlider";
import { SetAllDropdown } from "./SetAllDropdown";
import { StudyItem } from "./StudyItem";

interface SoloLearnContentProps {
  sessionItems: SessionItem[];
  themeSummary: string;
  study: ReturnType<typeof useSoloLearnState>;
  timer: ReturnType<typeof useSoloLearnTimer>;
  playingItemIndex: number | null;
  playItem: (index: number, item: SessionItem) => void;
  onSkip: () => void;
  onExit: () => void;
}

const toggleButtonClassName =
  "px-4 py-2 rounded-xl border-2 text-xs sm:text-sm font-bold uppercase tracking-widest transition hover:brightness-110";

const getToggleActiveStyle = (colors: ThemeColors) => ({
  backgroundColor: colors.primary.DEFAULT,
  borderColor: colors.primary.dark,
  color: colors.text.DEFAULT,
});

const getToggleInactiveStyle = (colors: ThemeColors) => ({
  backgroundColor: colors.background.elevated,
  borderColor: colors.primary.dark,
  color: colors.text.muted,
});

const listItemStyle = {
  contentVisibility: "auto",
  containIntrinsicSize: "220px 420px",
} as const;

export function SoloLearnContent({
  sessionItems,
  themeSummary,
  study,
  timer,
  playingItemIndex,
  playItem,
  onSkip,
  onExit,
}: SoloLearnContentProps) {
  const colors = useAppearanceColors();
  const hasMultipleThemes = new Set(sessionItems.map((item) => item.themeId)).size > 1;

  return (
    <SoloPageShell>
      <div className="relative z-10 flex-1 min-h-0 flex flex-col items-center w-full max-w-xl mx-auto px-6 pt-6 pb-0">
        <div className="absolute top-4 right-4 z-20 animate-slide-up delay-100">
          <SoloExitButton onExit={onExit} dataTestId="solo-learn-exit" />
        </div>

        <SoloHeader
          variant="shadow"
          subtitle={
            <p
              className="mt-2 text-xs sm:text-sm font-light tracking-wide"
              style={{ color: colors.text.muted }}
            >
              Study first, then jump into practice
            </p>
          }
        />

        <SoloStudyControls themeSummary={themeSummary} hasRevealableItems={sessionItems.length > 0} study={study} timer={timer} />

        <section
          className="relative z-10 w-full flex-1 min-h-0 rounded-3xl border-2 p-4 pt-6 mb-4 overflow-y-auto backdrop-blur-sm animate-slide-up delay-300"
          style={{
            backgroundColor: colors.background.DEFAULT,
            borderColor: colors.primary.dark,
            boxShadow: `0 20px 55px ${colors.primary.glow}`,
          }}
        >
          <div className="w-full relative space-y-3">
            {!study.isConfidenceLegendDismissed && (
              <div className="sticky top-2 z-10 max-w-full">
                <div
                  className="rounded-2xl border-2 px-4 py-3 backdrop-blur-sm"
                  style={{
                    backgroundColor: colors.background.elevated,
                    borderColor: colors.primary.dark,
                  }}
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <div
                      className="flex h-3 w-28 shrink-0 overflow-hidden rounded-full border"
                      style={{ borderColor: colors.primary.dark }}
                    >
                      {Object.values(CONFIDENCE_COLORS).map((color) => (
                        <div key={color} className="flex-1" style={{ backgroundColor: color }} />
                      ))}
                    </div>
                    <div className="max-w-[520px] flex-1 text-sm leading-snug" style={{ color: colors.text.muted }}>
                      Confidence sets the starting practice level.
                    </div>
                    <button
                      type="button"
                      aria-label="Dismiss confidence legend"
                      onClick={study.dismissConfidenceLegend}
                      className="ml-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition hover:brightness-110"
                      style={{ color: colors.text.muted }}
                      data-testid="solo-learn-confidence-dismiss"
                    >
                      <span className="text-lg leading-none">x</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {sessionItems.map((item, index) => {
              const itemKey = study.getItemKey(index);
              return (
                <div key={itemKey} style={listItemStyle}>
                  <StudyItem
                    item={item}
                    index={index}
                    itemKey={itemKey}
                    confidence={study.confidenceByItem[itemKey]}
                    revealedPositions={study.revealedByItem[itemKey]}
                    playingItemIndex={playingItemIndex}
                    showThemeLabel={hasMultipleThemes}
                    setConfidence={study.setConfidence}
                    reveal={study.reveal}
                    hide={study.hide}
                    playItem={playItem}
                  />
                </div>
              );
            })}
          </div>
        </section>

        <div className="w-full pb-[calc(env(safe-area-inset-bottom)+1.5rem)] animate-slide-up delay-400">
          <button
            onClick={onSkip}
            className={actionButtonClassName}
            style={getGradientButtonStyle(colors, "cta")}
            data-testid="solo-learn-skip"
          >
            Skip to Practice {"->"}
          </button>
        </div>
      </div>
    </SoloPageShell>
  );
}

function SoloStudyControls({ themeSummary, hasRevealableItems, study, timer }: {
  themeSummary: string;
  hasRevealableItems: boolean;
} & Pick<SoloLearnContentProps, "study" | "timer">) {
  const colors = useAppearanceColors();
  const [isSetAllOpen, setIsSetAllOpen] = useState(false);
  const { timeRemaining, timerColor } = timer;
  const { isAllRevealed, toggleRevealAll, setAllConfidence } = study;
  const getToggleStyle = (isActive: boolean) =>
    isActive ? getToggleActiveStyle(colors) : getToggleInactiveStyle(colors);

  return (
    <section
      className="relative z-30 w-full overflow-visible rounded-3xl border-2 p-5 text-center backdrop-blur-sm animate-slide-up delay-200"
      style={{
        backgroundColor: colors.background.DEFAULT,
        borderColor: colors.primary.dark,
        boxShadow: `0 18px 50px ${colors.primary.glow}`,
      }}
    >
      <div className="text-xs uppercase tracking-widest" style={{ color: colors.text.muted }}>
        Study Session
      </div>
      <div className="mt-1 text-lg font-semibold" style={{ color: colors.text.DEFAULT }}>
        {themeSummary}
      </div>
      {shouldShowSoloLearnTimer(timeRemaining) && (
        <div
          className="mt-4 text-5xl sm:text-6xl font-bold tracking-tight"
          style={{ color: timerColor }}
        >
          {getSoloLearnTimerLabel(timeRemaining)}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        {hasRevealableItems && (
          <button
            type="button"
            onClick={toggleRevealAll}
            className={`${toggleButtonClassName} min-w-[10rem]`}
            style={getToggleStyle(isAllRevealed)}
            data-testid="solo-learn-toggle-reveal-all"
          >
            {isAllRevealed ? "Hide All" : "Reveal All"}
          </button>
        )}
        <div className="relative">
          {/*
            The dropdown closes on any outside `pointerdown`. Without this, pressing
            the trigger would close it first and the click would reopen it.
          */}
          <button
            type="button"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => setIsSetAllOpen((open) => !open)}
            className={toggleButtonClassName}
            style={getToggleStyle(isSetAllOpen)}
            data-testid="solo-learn-set-all-trigger"
          >
            Set all
          </button>
          {isSetAllOpen && (
            <SetAllDropdown
              onSelect={(level) => {
                setAllConfidence(level);
                setIsSetAllOpen(false);
              }}
              onClose={() => setIsSetAllOpen(false)}
            />
          )}
        </div>
      </div>
    </section>
  );
}
