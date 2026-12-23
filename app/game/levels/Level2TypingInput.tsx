"use client";

import { stripIrr } from "@/lib/stringUtils";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { TypedAnswerForm } from "./components/TypedAnswerForm";
import type { CheckedLevelProps } from "./types";

/** Level 2 - free typing, with a dash shown for every letter of the answer. */
export function Level2TypingInput(props: CheckedLevelProps) {
  const colors = useAppearanceColors();
  const cleanAnswer = stripIrr(props.answer);
  const words = cleanAnswer.split(" ");

  return (
    <TypedAnswerForm {...props}>
      <div className="text-2xl font-mono tracking-widest flex flex-wrap justify-center">
        {words.map((word, wordIdx) => (
          <span key={wordIdx} className="inline-flex gap-1">
            {word.split("").map((_, charIdx) => (
              <span key={charIdx} style={{ color: colors.text.muted }}>_</span>
            ))}
            {wordIdx < words.length - 1 && (
              <span className="mx-3" style={{ color: colors.neutral.dark }}>•</span>
            )}
          </span>
        ))}
      </div>
      <div className="text-sm" style={{ color: colors.text.muted }}>
        ({cleanAnswer.length} characters{words.length > 1 ? " including spaces" : ""})
      </div>
    </TypedAnswerForm>
  );
}
