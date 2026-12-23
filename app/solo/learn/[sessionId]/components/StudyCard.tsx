"use client";

import type { ReactNode } from "react";
import { cssVarColors as colors } from "@/app/components/themeCssVars";
import { EyeIcon, EyeSlashIcon, SpeakerIcon } from "@/app/components/icons";
import { ConfidenceSlider, type ConfidenceLevel } from "./ConfidenceSlider";

/** What every study card needs, whether it holds a word or a sentence. */
export interface StudyControlProps {
  /** 1-based place in the list, shown as a corner badge. */
  position: number;
  confidence: ConfidenceLevel;
  maxConfidenceLevel: ConfidenceLevel;
  onConfidenceChange: (value: ConfidenceLevel) => void;
  revealedPositions: number[];
  onReveal: (positions: number[]) => void;
  onHide: () => void;
  isTTSPlaying: boolean;
  isTTSDisabled: boolean;
  onPlayTTS: () => void;
  dataTestIdBase: string;
}

interface StudyCardProps
  extends Omit<StudyControlProps, "revealedPositions" | "onReveal" | "onHide"> {
  hintsRemaining: number;
  isFullyRevealed: boolean;
  onToggleReveal: () => void;
  /** What the reveal button uncovers, for screen readers. */
  revealTarget: "answer" | "sentence";
  /** Why there is nothing to listen to, when there isn't. */
  audioMissingReason?: string;
  /** The prompt and its hidden answer. */
  children: ReactNode;
}

const buttonStyle = {
  backgroundColor: colors.background.elevated,
  borderColor: colors.primary.dark,
  color: colors.text.DEFAULT,
};
const disabledStyle = {
  backgroundColor: colors.background.DEFAULT,
  borderColor: colors.neutral.dark,
  color: colors.text.muted,
};
const playingStyle = {
  backgroundColor: colors.secondary.DEFAULT,
  borderColor: colors.secondary.dark,
  color: colors.text.DEFAULT,
};
const hintsAvailableStyle = {
  backgroundColor: colors.background.DEFAULT,
  borderColor: colors.primary.dark,
  color: colors.text.DEFAULT,
};

const iconButtonClassName =
  "flex h-9 w-9 items-center justify-center rounded-lg border-2 transition cursor-pointer hover:brightness-110 disabled:cursor-not-allowed disabled:hover:brightness-100";

/** The frame around a study item: position, confidence, and the hint, reveal and listen controls. */
export function StudyCard({
  position,
  confidence,
  maxConfidenceLevel,
  onConfidenceChange,
  hintsRemaining,
  isFullyRevealed,
  onToggleReveal,
  revealTarget,
  isTTSPlaying,
  isTTSDisabled,
  onPlayTTS,
  audioMissingReason,
  dataTestIdBase,
  children,
}: StudyCardProps) {
  const listenDisabled = isTTSDisabled || !!audioMissingReason;
  const RevealIcon = isFullyRevealed ? EyeSlashIcon : EyeIcon;

  return (
    <div
      className="relative rounded-2xl border-2 p-4 transition"
      style={{ backgroundColor: colors.background.DEFAULT, borderColor: colors.primary.dark }}
      data-testid={dataTestIdBase}
    >
      <div
        className="absolute left-3 top-3 flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold tabular-nums"
        style={buttonStyle}
        aria-hidden="true"
        data-testid={`${dataTestIdBase}-position`}
      >
        {position}
      </div>

      <div className="flex flex-col gap-3">
        <div className="min-w-0 text-center">{children}</div>

        <div
          className="flex flex-col items-center gap-1.5 border-t pt-2"
          style={{ borderColor: colors.primary.dark }}
        >
          <span
            className="text-[10px] font-semibold uppercase tracking-widest"
            style={{ color: colors.text.muted }}
          >
            Confidence
          </span>
          <ConfidenceSlider
            value={confidence}
            onChange={onConfidenceChange}
            maxLevel={maxConfidenceLevel}
            dataTestIdPrefix={`${dataTestIdBase}-confidence`}
          />
        </div>

        <div className="flex justify-center gap-2">
          <LabeledControl label="Hints">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-full border-2 text-sm font-bold tabular-nums"
              style={hintsRemaining > 0 ? hintsAvailableStyle : disabledStyle}
              data-testid={`${dataTestIdBase}-hints-remaining`}
            >
              {hintsRemaining}
            </div>
          </LabeledControl>

          <LabeledControl label={isFullyRevealed ? "Hide" : "Reveal"}>
            <button
              type="button"
              onClick={onToggleReveal}
              aria-label={`${isFullyRevealed ? "Hide" : "Reveal"} ${revealTarget}`}
              className={iconButtonClassName}
              style={buttonStyle}
              data-testid={`${dataTestIdBase}-reveal`}
            >
              <RevealIcon className="h-4 w-4" />
            </button>
          </LabeledControl>

          <LabeledControl label="Listen">
            <button
              type="button"
              onClick={onPlayTTS}
              disabled={listenDisabled}
              aria-label="Listen"
              title={audioMissingReason}
              className={iconButtonClassName}
              style={isTTSPlaying ? playingStyle : listenDisabled ? disabledStyle : buttonStyle}
              data-testid={`${dataTestIdBase}-tts`}
            >
              <SpeakerIcon className="h-4 w-4" />
            </button>
          </LabeledControl>
        </div>
      </div>
    </div>
  );
}

function LabeledControl({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      {children}
      <span
        className="text-[9px] font-semibold uppercase leading-none tracking-wide"
        style={{ color: colors.text.muted }}
      >
        {label}
      </span>
    </div>
  );
}
