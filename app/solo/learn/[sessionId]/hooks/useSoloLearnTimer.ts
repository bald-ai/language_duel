"use client";

import { useEffect, useState } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { isSoloStudyTimerInfinite } from "@/lib/soloLearnTimer";

/** Counts the study time down once the session is ready, turning from green to yellow to red. */
export function useSoloLearnTimer(durationSeconds: number, isSessionReady: boolean) {
  const { status } = useAppearanceColors();
  const [timeRemaining, setTimeRemaining] = useState(durationSeconds);

  useEffect(() => {
    if (!isSessionReady) return;
    const interval = setInterval(() => {
      setTimeRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [isSessionReady]);

  const fractionLeft = isSoloStudyTimerInfinite(durationSeconds) ? 1 : timeRemaining / durationSeconds;
  const timerColor = (
    fractionLeft > 0.5 ? status.success : fractionLeft > 0.17 ? status.warning : status.danger
  ).DEFAULT;

  return { timeRemaining, timerColor };
}
