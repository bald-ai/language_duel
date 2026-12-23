"use client";

import { memo, useMemo, useCallback } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import {
  buildLetterSlots,
  groupSlotsByWord,
  stripAnswerMarker,
  upperCaseLetter,
} from "@/lib/stringUtils";

interface LetterGroupsProps {
  answer: string;
  revealedPositions: number[];
  hintsRemaining: number;
  onRevealLetter: (position: number) => void;
  dataTestIdPrefix?: string;
}

export const LetterGroups = memo(function LetterGroups({
  answer,
  revealedPositions,
  hintsRemaining,
  onRevealLetter,
  dataTestIdPrefix,
}: LetterGroupsProps) {
  const colors = useAppearanceColors();
  // Memoize word groups computation to avoid recalculating on every render
  const wordGroups = useMemo(() => {
    const cleanAnswer = stripAnswerMarker(answer);
    return groupSlotsByWord(cleanAnswer, buildLetterSlots(cleanAnswer));
  }, [answer]);

  // Create a stable click handler
  const handleLetterClick = useCallback((idx: number, canReveal: boolean) => {
    if (canReveal) {
      onRevealLetter(idx);
    }
  }, [onRevealLetter]);

  return (
    <div className="flex flex-wrap justify-center gap-x-3 gap-y-2 cursor-default">
      {wordGroups.map((group, groupIdx) => (
        <div key={groupIdx} className="flex flex-wrap justify-center gap-1 items-end">
          {group.prefix && (
            <span className="text-base font-bold" style={{ color: colors.text.DEFAULT }}>
              {group.prefix}
            </span>
          )}
          {group.slots.map(({ originalIndex: idx, char: letter }) => {
            const isRevealed = revealedPositions.includes(idx);
            const canReveal = !isRevealed && hintsRemaining > 0;

            return (
              <div
                key={idx}
                onClick={() => handleLetterClick(idx, canReveal)}
                className={`w-5 h-6 flex items-end justify-center rounded border-b-2 transition-colors cursor-default ${
                  canReveal
                    ? "cursor-pointer hover:brightness-110"
                    : isRevealed
                    ? ""
                    : "cursor-not-allowed opacity-50"
                }`}
                data-testid={dataTestIdPrefix ? `${dataTestIdPrefix}-letter-${idx}` : undefined}
                style={{
                  backgroundColor: colors.background.elevated,
                  borderColor: colors.primary.dark,
                }}
              >
                {isRevealed && (
                  <span
                    className="text-base font-bold"
                    style={{ color: colors.text.DEFAULT, fontFamily: "system-ui, -apple-system, sans-serif" }}
                  >
                    {upperCaseLetter(letter)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
});

LetterGroups.displayName = "LetterGroups";
