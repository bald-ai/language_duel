"use client";

import { useEffect, useState } from "react";
import type { MutableRefObject } from "react";
import type { DuelPhase } from "@/lib/duel/phase";
import {
  QUESTION_TIMER_SECONDS,
  TIMER_UPDATE_INTERVAL_MS,
} from "@/lib/duelConstants";
import { clampTimerSeconds, getEffectiveQuestionStartTime } from "@/lib/duelTiming";

interface UseDuelQuestionTimerArgs {
  phase: DuelPhase;
  duelStatus: string;
  questionStartTime?: number;
  questionTimerPausedAt?: number;
  currentItemIndex?: number;
  questionIndex: number;
  myAnswered: boolean;
  hasTimedOutRef: MutableRefObject<boolean>;
  onTimeout: (questionIndex: number) => Promise<void>;
}

/** Whole seconds left on a word question, or null while no question is being answered. */
export function useDuelQuestionTimer({
  phase,
  duelStatus,
  questionStartTime,
  questionTimerPausedAt,
  currentItemIndex,
  questionIndex,
  myAnswered,
  hasTimedOutRef,
  onTimeout,
}: UseDuelQuestionTimerArgs) {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (phase !== "answering" || duelStatus !== "active" || !questionStartTime) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- timer state is synchronized to duel phase/status boundaries.
      setSecondsLeft(null);
      return;
    }

    const updateTimer = () => {
      const effectiveStartTime = getEffectiveQuestionStartTime(
        questionStartTime,
        currentItemIndex
      );
      const now = questionTimerPausedAt ?? Date.now();
      const elapsed = (now - effectiveStartTime) / 1000;
      const remaining = clampTimerSeconds(
        QUESTION_TIMER_SECONDS - elapsed,
        QUESTION_TIMER_SECONDS
      );
      // Whole seconds: that is all the screen shows, so ticks in between render nothing.
      setSecondsLeft(Math.ceil(remaining));

      if (remaining <= 0 && !hasTimedOutRef.current) {
        hasTimedOutRef.current = true;

        if (!myAnswered) {
          onTimeout(questionIndex).catch(() => undefined);
        }
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, TIMER_UPDATE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [
    phase,
    duelStatus,
    questionStartTime,
    questionTimerPausedAt,
    currentItemIndex,
    questionIndex,
    myAnswered,
    hasTimedOutRef,
    onTimeout,
  ]);

  return secondsLeft;
}
