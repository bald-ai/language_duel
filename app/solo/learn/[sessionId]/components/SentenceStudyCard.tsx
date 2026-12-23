"use client";

import { cssVarColors as colors } from "@/app/components/themeCssVars";
import { tokenizeSpanishSentence } from "@/lib/themes/sentenceValidation";
import type { SessionSentenceItem } from "@/lib/sessionItems";
import { StudyCard, type StudyControlProps } from "./StudyCard";

/** Studies one sentence: each Spanish word stays hidden until tapped or revealed at once. */
export function SentenceStudyCard({
  sentence,
  showThemeLabel,
  revealedPositions,
  onReveal,
  onHide,
  ...controls
}: StudyControlProps & { sentence: SessionSentenceItem; showThemeLabel: boolean }) {
  const { dataTestIdBase } = controls;
  const tokens = tokenizeSpanishSentence(sentence.spanishSentence);
  const hintsRemaining = Math.max(0, tokens.length - revealedPositions.length);
  const isFullyRevealed = tokens.length > 0 && hintsRemaining === 0;

  return (
    <StudyCard
      {...controls}
      hintsRemaining={hintsRemaining}
      isFullyRevealed={isFullyRevealed}
      onToggleReveal={isFullyRevealed ? onHide : () => onReveal(tokens.map((_, index) => index))}
      revealTarget="sentence"
      audioMissingReason={
        sentence.ttsStorageId ? undefined : "Sentence audio has not been generated"
      }
    >
      {showThemeLabel && (
        <div
          className="mb-2 text-[10px] font-bold uppercase tracking-widest"
          style={{ color: colors.text.muted }}
          data-testid={`${dataTestIdBase}-theme`}
        >
          {sentence.themeName}
        </div>
      )}
      <div
        className="px-8 text-base font-semibold leading-snug"
        style={{ color: colors.text.DEFAULT }}
        data-testid={`${dataTestIdBase}-english`}
      >
        {sentence.englishPrompt}
      </div>

      <div className="mt-3 flex min-h-[34px] flex-wrap items-center justify-center gap-1.5">
        {tokens.map((token, index) =>
          revealedPositions.includes(index) ? (
            <span
              key={index}
              className="rounded-[10px] border-2 px-2.5 py-1.5 text-[15px] font-semibold leading-none"
              style={{
                backgroundColor: colors.background.elevated,
                borderColor: colors.primary.dark,
                color: colors.text.DEFAULT,
              }}
              data-testid={`${dataTestIdBase}-token-${index}`}
            >
              {token}
            </span>
          ) : (
            <button
              key={index}
              type="button"
              onClick={() => onReveal([index])}
              aria-label={`Reveal word ${index + 1}`}
              className="min-w-[54px] rounded-[10px] border-2 px-2.5 py-1.5 text-[15px] font-semibold leading-none tracking-[2px] transition hover:brightness-105"
              style={{
                backgroundColor: colors.background.elevated,
                borderColor: colors.neutral.dark,
                color: colors.text.muted,
              }}
              data-testid={`${dataTestIdBase}-token-${index}`}
            >
              •••
            </button>
          )
        )}
      </div>
    </StudyCard>
  );
}
