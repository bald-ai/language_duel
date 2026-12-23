"use client";
import { useState, type ReactNode } from "react";
import type { ThemeColors as Colors } from "@/lib/appearance";
import type { LearningLanguage } from "@/lib/languages";
import { RELAY_ANSWER_TIMEOUT_MS } from "@/lib/duelConstants";
import { NONE_OF_ABOVE } from "@/lib/answerShuffle";
import { useRelayCountdown } from "../hooks/useRelayCountdown";
import type { ViewerSafeDuel } from "@/convex/helpers/viewerSafeDuel";
import type { RelayServedQuestion } from "../hooks/relaySessionTypes";
import {
  AnswerOptionButton,
  computeOptionState,
  type OptionContext,
} from "./AnswerOptionButton";
import { relayFooterButtonClass, buildRelayStyles } from "./relayStyles";

interface RelayAnswerAreaProps {
  served: RelayServedQuestion | null;
  /** The answerer's language, which the options are in. */
  language: LearningLanguage;
  amAnswerer: boolean;
  showFeedback: boolean;
  active: boolean;
  startedAt: number | undefined;
  onTimeout: () => void;
  lastResult: ViewerSafeDuel["relayLastResult"] | null;
  /** The word they had to know, once revealed. */
  playedAnswer: string | null;
  /** The item in the language that wasn't played. Shown with the feedback. */
  otherLanguage: ReactNode;
  theirName: string;
  isLastItem: boolean;
  onAnswer: (value: string) => void;
  onAdvance: () => void;
  colors: Colors;
}

// Owns the answerer's tentative selection. Keyed on the assigned position by the
// parent, so a new round remounts it and the selection resets without an effect.
export function RelayAnswerArea({
  served,
  language,
  amAnswerer,
  showFeedback,
  active,
  startedAt,
  onTimeout,
  lastResult,
  playedAnswer,
  otherLanguage,
  theirName,
  isLastItem,
  onAnswer,
  onAdvance,
  colors,
}: RelayAnswerAreaProps) {
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const secondsLeft = useRelayCountdown(
    active,
    startedAt,
    RELAY_ANSWER_TIMEOUT_MS,
    onTimeout,
  );

  const correctOption = getRevealedCorrectOption(served);
  const optionContext = getRelayOptionContext({
    selectedAnswer,
    showFeedback,
    lastResult,
    correctOption,
    playedAnswer,
  });
  return (
    <>
      <RelayWordTimer
        showFeedback={showFeedback}
        secondsLeft={secondsLeft}
        colors={colors}
      />
      <RelayWordOptions
        served={served}
        language={language}
        amAnswerer={amAnswerer}
        showFeedback={showFeedback}
        optionContext={optionContext}
        setSelectedAnswer={setSelectedAnswer}
      />
      <RelayWordFeedback
        showFeedback={showFeedback}
        lastResult={lastResult}
        amAnswerer={amAnswerer}
        isHidden={correctOption === NONE_OF_ABOVE}
        playedAnswer={playedAnswer}
        theirName={theirName}
        colors={colors}
      />
      {showFeedback && otherLanguage}
      <RelayWordActions
        amAnswerer={amAnswerer}
        showFeedback={showFeedback}
        selectedAnswer={selectedAnswer}
        onAnswer={onAnswer}
        onAdvance={onAdvance}
        isLastItem={isLastItem}
        colors={colors}
      />
    </>
  );
}
function getRevealedCorrectOption(
  served: RelayServedQuestion | null,
): string | null {
  return served?.kind === "word" ? (served.correctOption ?? null) : null;
}
function getRelayOptionContext({
  selectedAnswer,
  showFeedback,
  lastResult,
  correctOption,
  playedAnswer,
}: Pick<RelayAnswerAreaProps, "showFeedback" | "lastResult" | "playedAnswer"> & {
  selectedAnswer: string | null;
  correctOption: string | null;
}): OptionContext {
  return {
    answer: "",
    selectedAnswer: showFeedback
      ? (lastResult?.chosen ?? null)
      : selectedAnswer,
    correctAnswer: playedAnswer,
    hasNoneOption:
      correctOption !== null ? correctOption === NONE_OF_ABOVE : null,
    isShowingFeedback: showFeedback,
    eliminatedOptions: [],
    canEliminate: false,
    opponentAnswer: null,
    showOpponentPick: false,
  };
}
function RelayWordTimer({
  showFeedback,
  secondsLeft,
  colors,
}: Pick<RelayAnswerAreaProps, "showFeedback" | "colors"> & {
  secondsLeft: number | null;
}) {
  return (
    <>
      {!showFeedback && secondsLeft !== null && (
        <div
          className="mb-4 text-3xl font-bold tabular-nums"
          style={{ color: colors.text.DEFAULT }}
          data-testid="relay-timer"
        >
          {secondsLeft}
          <span className="text-xs ml-1" style={{ color: colors.text.muted }}>
            sec
          </span>
        </div>
      )}
    </>
  );
}
function RelayWordOptions({
  served,
  language,
  amAnswerer,
  showFeedback,
  optionContext,
  setSelectedAnswer,
}: Pick<RelayAnswerAreaProps, "served" | "language" | "amAnswerer" | "showFeedback"> & {
  optionContext: OptionContext;
  setSelectedAnswer: (value: string) => void;
}) {
  return (
    <>
      {served && served.kind === "word" && (
        <div className="grid grid-cols-2 gap-2 sm:gap-3 w-full max-w-md">
          {served.options.map((option: string, index: number) => {
            const state = computeOptionState(option, {
              ...optionContext,
              answer: option,
            });
            return (
              <AnswerOptionButton
                key={`${option}-${index}`}
                answer={option}
                displayText={state.text}
                language={language}
                state={state}
                onClick={() => {
                  if (amAnswerer && !showFeedback) setSelectedAnswer(option);
                }}
                isShowingFeedback={showFeedback}
                hasNoneOption={optionContext.hasNoneOption === true}
                dataTestId={`relay-answer-${index}`}
              />
            );
          })}
        </div>
      )}
    </>
  );
}
function RelayWordFeedback({
  showFeedback,
  lastResult,
  amAnswerer,
  isHidden,
  playedAnswer,
  theirName,
  colors,
}: Pick<
  RelayAnswerAreaProps,
  "showFeedback" | "lastResult" | "amAnswerer" | "playedAnswer" | "theirName" | "colors"
> & {
  /** "None of the above" was right, so the word is not among the options. */
  isHidden: boolean;
}) {
  return (
    <>
      {showFeedback && lastResult ? (
        <div
          className="mt-4 text-center text-sm font-medium"
          style={{
            color: lastResult.correct
              ? colors.status.success.light
              : colors.status.danger.light,
          }}
          data-testid="relay-feedback"
        >
          {feedbackText(lastResult.correct, amAnswerer, isHidden, playedAnswer)}
        </div>
      ) : (
        !amAnswerer && (
          <div
            className="mt-4 text-sm"
            style={{ color: colors.text.muted }}
            data-testid="relay-watching"
          >
            {theirName} is answering…
          </div>
        )
      )}
    </>
  );
}
function RelayWordActions({
  amAnswerer,
  showFeedback,
  selectedAnswer,
  onAnswer,
  onAdvance,
  isLastItem,
  colors,
}: Pick<
  RelayAnswerAreaProps,
  | "amAnswerer"
  | "showFeedback"
  | "onAnswer"
  | "onAdvance"
  | "isLastItem"
  | "colors"
> & { selectedAnswer: string | null }) {
  const styles = buildRelayStyles(colors);
  return (
    <>
      {amAnswerer && !showFeedback && (
        <button
          className={relayFooterButtonClass}
          style={selectedAnswer ? styles.ctaEnabled : styles.ctaDisabled}
          disabled={!selectedAnswer}
          onClick={() => selectedAnswer && onAnswer(selectedAnswer)}
          data-testid="relay-confirm"
        >
          Confirm Answer
        </button>
      )}
      {amAnswerer && showFeedback && (
        <button
          className={relayFooterButtonClass}
          style={styles.ctaEnabled}
          onClick={onAdvance}
          data-testid="relay-continue"
        >
          {isLastItem ? "See Results" : "Continue"}
        </button>
      )}
    </>
  );
}

function feedbackText(
  correct: boolean,
  mine: boolean,
  isHidden: boolean,
  playedAnswer: string | null,
): string {
  const who = mine ? "You" : "They";
  if (correct) return `${who} got it${isHidden ? ` — it's ${playedAnswer}` : ""}`;
  return `${who} missed${playedAnswer ? ` — answer: ${playedAnswer}` : ""}`;
}
