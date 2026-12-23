"use client";

import type { DuelDifficultyPreset } from "@/lib/difficultyUtils";
import { DUEL_DIFFICULTY_OPTIONS } from "./challengeOptions";
import { ChoiceRow } from "./ChoiceRow";

interface DifficultySelectorProps {
  selectedDifficulty: DuelDifficultyPreset;
  onSelect: (preset: DuelDifficultyPreset) => void;
}

export function DifficultySelector({ selectedDifficulty, onSelect }: DifficultySelectorProps) {
  return (
    <div className="space-y-2">
      {DUEL_DIFFICULTY_OPTIONS.map((option) => (
        <ChoiceRow
          key={option.preset}
          label={option.label}
          labelClassName="font-bold"
          description={option.description}
          hint={option.isDefault ? "Default" : undefined}
          isSelected={selectedDifficulty === option.preset}
          onSelect={() => onSelect(option.preset)}
          dataTestId={`duel-modal-difficulty-${option.preset}`}
        />
      ))}
    </div>
  );
}
