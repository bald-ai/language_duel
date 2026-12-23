import { useCallback, useEffect, useState } from "react";
import type { Doc } from "@/convex/_generated/dataModel";
import { clampTimerSeconds, getEffectiveQuestionStartTime } from "@/lib/duelTiming";
import { SENTENCE_TIMER_SECONDS } from "@/lib/themes/sentenceConstants";

/** Seconds left on the current sentence, including time added by hints. */
export function useSentenceTimer(duel: Doc<"duels">): number {
  const { questionStartTime, currentItemIndex } = duel;
  // Hints raise the total instead of moving the start time, so their seconds count once.
  const totalSeconds = SENTENCE_TIMER_SECONDS + (duel.currentQuestionTimerBonusSeconds ?? 0);

  const readSecondsLeft = useCallback(() => {
    if (!questionStartTime) return totalSeconds;
    const startedAt = getEffectiveQuestionStartTime(questionStartTime, currentItemIndex);
    const elapsed = Math.floor((Date.now() - startedAt) / 1000);
    return clampTimerSeconds(totalSeconds - elapsed, totalSeconds);
  }, [questionStartTime, currentItemIndex, totalSeconds]);

  const [secondsLeft, setSecondsLeft] = useState(readSecondsLeft);

  useEffect(() => {
    const tick = () => setSecondsLeft(readSecondsLeft());
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [readSecondsLeft]);

  return secondsLeft;
}
