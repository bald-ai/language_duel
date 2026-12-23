"use client";

import { useState, type ReactNode } from "react";
import { normalizeForComparison, stripIrr } from "@/lib/stringUtils";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import type { CheckedLevelProps } from "../types";
import { LevelActions } from "./LevelActions";

/** Type the whole answer and submit it once. `children` is the level's hint above the field. */
export function TypedAnswerForm({
  answer,
  onCorrect,
  onWrong,
  onSkip,
  dataTestIdBase,
  children,
}: CheckedLevelProps & { children?: ReactNode }) {
  const colors = useAppearanceColors();
  const [inputValue, setInputValue] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const cleanAnswer = stripIrr(answer);
  const trimmedInput = inputValue.trim();
  const isCorrect = normalizeForComparison(trimmedInput) === normalizeForComparison(cleanAnswer);

  const handleSubmit = () => {
    if (submitted || !trimmedInput) return;
    setSubmitted(true);
    if (isCorrect) {
      onCorrect(trimmedInput);
    } else {
      onWrong(trimmedInput);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      {children}
      {cleanAnswer.includes(" ") && !submitted && (
        <div className="text-xs" style={{ color: colors.status.warning.light }}>
          Include spaces between words
        </div>
      )}
      <input
        type="text"
        value={inputValue}
        onChange={(e) => setInputValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            handleSubmit();
          }
        }}
        disabled={submitted}
        className="w-full max-w-xs px-4 py-3 text-lg text-center border-2 focus:outline-none rounded-2xl"
        style={{
          backgroundColor: colors.background.elevated,
          borderColor: colors.primary.dark,
          color: colors.text.DEFAULT,
        }}
        placeholder="Type your answer..."
        autoFocus
        data-testid={dataTestIdBase ? `${dataTestIdBase}-input` : undefined}
      />
      {!submitted && (
        <LevelActions
          onSkip={onSkip}
          onConfirm={handleSubmit}
          confirmDisabled={!trimmedInput}
          dataTestIdBase={dataTestIdBase}
          confirmTestId="submit"
        />
      )}
      {submitted && !isCorrect && (
        <div style={{ color: colors.status.danger.light }}>
          Wrong! The answer was: <span className="font-bold">{cleanAnswer}</span>
        </div>
      )}
    </div>
  );
}
