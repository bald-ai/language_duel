"use client";

import { useEffect, useState } from "react";

/** Milliseconds left until a timestamp, refreshed every second until it reaches zero. */
export function useCountdown(targetTimestamp: number): number {
  const [now, setNow] = useState(() => Date.now());
  const timeRemaining = Math.max(0, targetTimestamp - now);
  const isExpired = timeRemaining === 0;

  useEffect(() => {
    if (isExpired) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [isExpired]);

  return timeRemaining;
}
