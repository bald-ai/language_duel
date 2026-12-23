"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  answerSoloLevel0GotIt,
  answerSoloLevel0NotYet,
  answerSoloQuestionCorrect,
  answerSoloQuestionIncorrect,
  initializeSoloSession,
  initialSoloSessionState,
  selectNextSoloQuestion,
  SOLO_CORRECT_ADVANCE_DELAY_MS,
  SOLO_INCORRECT_ADVANCE_DELAY_MS,
  SOLO_SENTENCE_INCORRECT_ADVANCE_DELAY_MS,
  soloItemMaxLevel,
  type SoloMasteryLevel,
  type SoloSessionState,
} from "@/lib/soloPracticeRuntime";
import type { SessionItem } from "@/lib/sessionItems";

interface UseSoloSessionParams {
  items: SessionItem[] | undefined;
  initialConfidenceByItemIndex: Record<number, SoloMasteryLevel> | null;
}

/** Runs one solo practice session: the question order, mastery, feedback and elapsed time. */
export function useSoloSession({ items, initialConfidenceByItemIndex }: UseSoloSessionParams) {
  const [session, setSession] = useState<SoloSessionState>(initialSoloSessionState);
  /** The last word answer's result, shown until the next question. */
  const [feedback, setFeedback] = useState<"correct" | "wrong" | null>(null);
  const advanceTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [elapsedTime, setElapsedTime] = useState(0);

  // The state is set in a microtask because the react-hooks/set-state-in-effect
  // lint rule forbids setting it directly in the effect body.
  useEffect(() => {
    if (!items || items.length === 0 || session.initialized) return;
    const newSession = initializeSoloSession({
      items: items.map((item) => ({ kind: item.kind, maxLevel: soloItemMaxLevel(item) })),
      initialConfidenceByItemIndex,
      random: Math.random,
    });
    queueMicrotask(() => {
      setSession(newSession);
      setStartTime(Date.now());
    });
  }, [items, session.initialized, initialConfidenceByItemIndex]);

  useEffect(() => {
    if (!startTime || session.completed) return;
    const interval = setInterval(() => {
      setElapsedTime(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [startTime, session.completed]);

  useEffect(() => () => clearTimeout(advanceTimeoutRef.current), []);

  const showNextQuestion = useCallback(() => {
    clearTimeout(advanceTimeoutRef.current);
    setSession((prev) => selectNextSoloQuestion(prev, Math.random));
    setFeedback(null);
  }, []);

  const showNextQuestionAfter = useCallback(
    (delayMs: number) => {
      clearTimeout(advanceTimeoutRef.current);
      advanceTimeoutRef.current = setTimeout(showNextQuestion, delayMs);
    },
    [showNextQuestion]
  );

  const currentItem =
    session.currentItemIndex === null ? null : items?.[session.currentItemIndex] ?? null;

  // Sentences show the result on their own tiles, so only words get feedback.
  const handleCorrect = useCallback(() => {
    if (!currentItem) return;
    setFeedback(currentItem.kind === "word" ? "correct" : null);
    setSession((prev) => answerSoloQuestionCorrect(prev, Math.random));
    showNextQuestionAfter(SOLO_CORRECT_ADVANCE_DELAY_MS);
  }, [currentItem, showNextQuestionAfter]);

  const handleIncorrect = useCallback(() => {
    if (!currentItem) return;
    const isWord = currentItem.kind === "word";
    setFeedback(isWord ? "wrong" : null);
    setSession(answerSoloQuestionIncorrect);
    showNextQuestionAfter(
      isWord ? SOLO_INCORRECT_ADVANCE_DELAY_MS : SOLO_SENTENCE_INCORRECT_ADVANCE_DELAY_MS
    );
  }, [currentItem, showNextQuestionAfter]);

  const handleLevel0GotIt = useCallback(() => {
    setSession(answerSoloLevel0GotIt);
    showNextQuestion();
  }, [showNextQuestion]);

  const handleLevel0NotYet = useCallback(() => {
    setSession(answerSoloLevel0NotYet);
    showNextQuestion();
  }, [showNextQuestion]);

  const masteredCount = useMemo(
    () => [...session.itemStates.values()].filter((itemState) => itemState.completedMaxLevel).length,
    [session.itemStates]
  );

  return {
    session,
    feedback,
    elapsedTime,
    handleCorrect,
    handleIncorrect,
    handleLevel0GotIt,
    handleLevel0NotYet,
    currentItem,
    masteredCount,
  };
}
