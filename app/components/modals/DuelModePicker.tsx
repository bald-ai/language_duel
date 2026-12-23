"use client";

import type { DuelMode } from "@/lib/duelMode";
import { DUEL_MODE_OPTIONS } from "./challengeOptions";
import { ChoiceRow } from "./ChoiceRow";

interface DuelModePickerProps {
  selectedMode: DuelMode;
  onSelectMode: (mode: DuelMode) => void;
  dataTestIdPrefix: string;
  /** When set, only these modes are offered (e.g. boss/SR exclude relay). */
  allowedModes?: readonly DuelMode[];
  /**
   * Modes the user cannot pick right now, paired with the reason shown to
   * explain why. Visible but disabled — distinct from `allowedModes`, which
   * removes the row entirely.
   */
  disabledModes?: Partial<Record<DuelMode, string>>;
}

export function DuelModePicker({
  selectedMode,
  onSelectMode,
  dataTestIdPrefix,
  allowedModes,
  disabledModes,
}: DuelModePickerProps) {
  const options = allowedModes
    ? DUEL_MODE_OPTIONS.filter((option) => allowedModes.includes(option.mode))
    : DUEL_MODE_OPTIONS;

  return (
    <div className="space-y-2">
      {options.map((option) => (
        <ChoiceRow
          key={option.mode}
          label={option.label}
          labelClassName="font-bold"
          description={option.description}
          icon={option.icon}
          isSelected={option.mode === selectedMode}
          disabledReason={disabledModes?.[option.mode]}
          onSelect={() => onSelectMode(option.mode)}
          dataTestId={`${dataTestIdPrefix}-${option.mode}`}
        />
      ))}
    </div>
  );
}
