"use client";

import { cssVarColors as colors } from "@/app/components/themeCssVars";
import type { SessionWordItem } from "@/lib/sessionItems";
import { buildLetterSlots, groupSlotsByWord, revealablePositions, stripIrr } from "@/lib/stringUtils";
import { StudyCard, type StudyControlProps } from "./StudyCard";

/** One hint is available for every this many letters. */
const LETTERS_PER_HINT = 3;

/** Studies one word: its Spanish letters stay hidden until tapped or revealed at once. */
export function WordCard({
  word,
  revealedPositions,
  onReveal,
  onHide,
  ...controls
}: StudyControlProps & { word: SessionWordItem }) {
  const allPositions = revealablePositions(word.answer);
  const isFullyRevealed = allPositions.every((position) => revealedPositions.includes(position));
  const hintsRemaining = Math.max(
    0,
    Math.ceil(allPositions.length / LETTERS_PER_HINT) - revealedPositions.length
  );
  const letterGroups = groupSlotsByWord(buildLetterSlots(stripIrr(word.answer)));

  return (
    <StudyCard
      {...controls}
      hintsRemaining={hintsRemaining}
      isFullyRevealed={isFullyRevealed}
      onToggleReveal={isFullyRevealed ? onHide : () => onReveal(allPositions)}
      revealTarget="answer"
    >
      <div className="font-medium text-lg mb-1" style={{ color: colors.text.DEFAULT }}>
        {word.word}
      </div>
      <div className="flex flex-wrap justify-center gap-x-3 gap-y-2 cursor-default">
        {letterGroups.map((letters, groupIndex) => (
          <div key={groupIndex} className="inline-flex gap-1 flex-nowrap">
            {letters.map(({ char, originalIndex }) => {
              const isRevealed = revealedPositions.includes(originalIndex);
              const canReveal = !isRevealed && hintsRemaining > 0;
              return (
                <div
                  key={originalIndex}
                  onClick={canReveal ? () => onReveal([originalIndex]) : undefined}
                  className={`w-5 h-6 flex items-end justify-center rounded border-b-2 transition-colors ${
                    canReveal
                      ? "cursor-pointer hover:brightness-110"
                      : isRevealed
                        ? "cursor-default"
                        : "cursor-not-allowed opacity-50"
                  }`}
                  style={{
                    backgroundColor: colors.background.elevated,
                    borderColor: colors.primary.dark,
                  }}
                  data-testid={`${controls.dataTestIdBase}-hint-letter-${originalIndex}`}
                >
                  {isRevealed && (
                    <span
                      className="text-base font-bold"
                      style={{ color: colors.text.DEFAULT, fontFamily: "system-ui, -apple-system, sans-serif" }}
                    >
                      {char.toUpperCase()}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </StudyCard>
  );
}
