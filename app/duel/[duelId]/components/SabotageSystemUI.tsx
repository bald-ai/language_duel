"use client";

import { SABOTAGE_OPTIONS } from "@/app/game/sabotage/options";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { MAX_SABOTAGES } from "@/lib/sabotage/constants";
import type { SabotageEffect } from "@/lib/sabotage/types";

interface SabotageSystemUIProps {
  sabotagesRemaining: number;
  /** Blocked for this question, whatever is left of the budget. */
  disabled: boolean;
  onSendSabotage: (effect: SabotageEffect) => void;
  dataTestIdBase: string;
}

/** PvP only: one button per sabotage effect, with the remaining uses. */
export function SabotageSystemUI({
  sabotagesRemaining,
  disabled,
  onSendSabotage,
  dataTestIdBase,
}: SabotageSystemUIProps) {
  const colors = useAppearanceColors();
  const buttonsDisabled = disabled || sabotagesRemaining <= 0;

  const containerStyle = {
    borderColor: colors.primary.dark,
    backgroundColor: `${colors.background.DEFAULT}CC`,
  };
  const disabledButtonStyle = {
    borderColor: colors.neutral.dark,
    backgroundColor: colors.background.DEFAULT,
    color: colors.text.muted,
  };
  const enabledButtonStyle = {
    borderColor: colors.primary.dark,
    backgroundColor: colors.background.elevated,
    color: colors.text.DEFAULT,
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className="text-sm font-medium uppercase tracking-wider opacity-80"
        style={{ color: colors.text.DEFAULT }}
      >
        Sabotage{" "}
        <span className="tabular-nums">
          {sabotagesRemaining}/{MAX_SABOTAGES}
        </span>
      </div>

      <div
        className="flex items-center justify-center gap-2 px-3 py-2 rounded-2xl border backdrop-blur-md shadow-xl"
        style={containerStyle}
      >
        {SABOTAGE_OPTIONS.map((option) => (
          <button
            key={option.effect}
            onClick={() => onSendSabotage(option.effect)}
            disabled={buttonsDisabled}
            className={`h-11 w-11 rounded-xl border-2 flex items-center justify-center text-xl transition-all ${
              buttonsDisabled
                ? "cursor-not-allowed opacity-60"
                : "hover:brightness-110 active:scale-95"
            }`}
            style={buttonsDisabled ? disabledButtonStyle : enabledButtonStyle}
            title={option.label}
            data-testid={`${dataTestIdBase}-${option.effect}`}
          >
            {option.emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
