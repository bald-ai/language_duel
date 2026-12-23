import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { ViewerSafeDuel } from "@/convex/helpers/viewerSafeDuel";
import { getTbtQuestionTimeoutSeconds } from "@/lib/duel/tbtEngine";
import {
  clampTimerSeconds,
  getEffectiveQuestionStartTime,
} from "@/lib/duelTiming";

/** Shared sentence clock; either participant can notify the idempotent server timeout. */
export function useTbtQuestionClock(duel: ViewerSafeDuel) {
  const questionTimeout = useMutation(api.tbtDuel.tbtQuestionTimeout);
  const isCompleted = duel.status === "completed";
  const questionIndex = duel.currentItemIndex;
  const questionStartTime = duel.questionStartTime;
  const timeoutSeconds = getTbtQuestionTimeoutSeconds(
    duel.viewerLanguage !== duel.partnerLanguage,
  );
  const [secondsLeft, setSecondsLeft] = useState(timeoutSeconds);
  const firedForRef = useRef<number | null>(null);

  useEffect(() => {
    if (isCompleted || questionStartTime === undefined) return;
    const tick = () => {
      const effectiveStart = getEffectiveQuestionStartTime(
        questionStartTime,
        questionIndex,
      );
      const remainingMs = effectiveStart + timeoutSeconds * 1000 - Date.now();
      setSecondsLeft(
        clampTimerSeconds(Math.ceil(remainingMs / 1000), timeoutSeconds),
      );
      if (remainingMs <= 0 && firedForRef.current !== questionIndex) {
        firedForRef.current = questionIndex;
        questionTimeout({ duelId: duel._id, questionIndex }).catch(() => {
          // A failed request can be retried on a later tick; the server verifies its window.
          firedForRef.current = null;
        });
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [
    questionStartTime,
    questionIndex,
    timeoutSeconds,
    isCompleted,
    duel._id,
    questionTimeout,
  ]);
  return secondsLeft;
}
