"use client";

import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import type { HintType } from "@/lib/hintPool/types";
import type { SentenceHintType } from "@/lib/sentenceGameplay/hints";

interface HintButton<T extends string> {
  type: T;
  /** Shown to the player, so time hints name their full effective bonus. */
  label: string;
  emoji: string;
  testId: string;
}

export const WORD_HINT_BUTTONS: ReadonlyArray<HintButton<HintType>> = [
  { type: "fifty_fifty", label: "50/50", emoji: "✂️", testId: "duel-hint-fifty-fifty" },
  // +10 from the hint itself plus the +5 every word hint grants.
  { type: "plus_ten_seconds", label: "+15 Seconds", emoji: "⏰", testId: "duel-hint-plus-ten" },
  { type: "anagram", label: "Anagram", emoji: "🔀", testId: "duel-hint-anagram" },
  { type: "letter_count", label: "Letter Count", emoji: "🔢", testId: "duel-hint-letter-count" },
];

export const SENTENCE_HINT_BUTTONS: ReadonlyArray<HintButton<SentenceHintType>> = [
  // +20 from the freeze itself plus the +10 every sentence hint grants.
  { type: "freeze_time", label: "Freeze (+30s)", emoji: "⏱️", testId: "sentence-hint-freeze-time" },
  { type: "remove_distractor", label: "Remove distractors", emoji: "✂️", testId: "sentence-hint-remove-distractor" },
  { type: "reveal_tiles", label: "Reveal 2 tiles", emoji: "✨", testId: "sentence-hint-reveal-tiles" },
];

interface HintPoolUIProps<T extends string> {
  buttons: ReadonlyArray<HintButton<T>>;
  usedHints: T[];
  currentQuestionHintFired: boolean;
  onFireHint: (type: T) => void;
}

/** The PvE pool both players share: each hint once per duel, at most one per question. */
export function HintPoolUI<T extends string>({
  buttons,
  usedHints,
  currentQuestionHintFired,
  onFireHint,
}: HintPoolUIProps<T>) {
  const colors = useAppearanceColors();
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
    borderColor: colors.secondary.dark,
    backgroundColor: colors.background.elevated,
    color: colors.text.DEFAULT,
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className="text-sm font-medium uppercase tracking-wider opacity-80"
        style={{ color: colors.text.DEFAULT }}
      >
        Hint pool{" "}
        <span className="tabular-nums">
          {usedHints.length}/{buttons.length}
        </span>
      </div>

      <div
        className="flex items-center justify-center gap-2 px-3 py-2 rounded-2xl border backdrop-blur-md shadow-xl"
        style={containerStyle}
      >
        {buttons.map((hint) => {
          const disabled = currentQuestionHintFired || usedHints.includes(hint.type);

          return (
            <button
              key={hint.type}
              type="button"
              onClick={() => onFireHint(hint.type)}
              disabled={disabled}
              className={`h-11 w-11 rounded-xl border-2 flex items-center justify-center text-xl transition-all ${
                disabled
                  ? "cursor-not-allowed opacity-60"
                  : "hover:brightness-110 active:scale-95"
              }`}
              style={disabled ? disabledButtonStyle : enabledButtonStyle}
              title={hint.label}
              data-testid={hint.testId}
            >
              {hint.emoji}
            </button>
          );
        })}
      </div>
    </div>
  );
}
