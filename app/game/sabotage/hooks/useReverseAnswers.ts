"use client";

import { useEffect, useState } from "react";
import type { SabotageEffect } from "@/lib/sabotage/types";
import {
  REVERSE_HOLD_MS,
  REVERSE_SCRAMBLE_MS,
  REVERSE_TICK_MS,
} from "@/lib/sabotage/constants";
import { reverseText, scrambleTextKeepSpaces } from "../utils/textTransforms";

interface UseReverseAnswersProps {
  activeSabotage: SabotageEffect | null;
  answers: string[];
}

/** Text to show instead of the answers while "reverse" runs: plain, scrambling, then reversed. */
export function useReverseAnswers({ activeSabotage, answers }: UseReverseAnswersProps) {
  const [reverseAnimatedAnswers, setReverseAnimatedAnswers] = useState<string[] | null>(null);
  // Every duel update delivers a new but equal array. Keying on the text keeps
  // the scramble from starting over each time.
  const answersKey = answers.join("\n");

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    if (activeSabotage === "reverse") {
      const texts = answersKey.split("\n");
      const scrambleUntil = (endsAt: number) => {
        if (Date.now() >= endsAt) {
          setReverseAnimatedAnswers(texts.map(reverseText));
          return;
        }
        setReverseAnimatedAnswers(texts.map(scrambleTextKeepSpaces));
        timer = setTimeout(() => scrambleUntil(endsAt), REVERSE_TICK_MS);
      };
      timer = setTimeout(() => {
        setReverseAnimatedAnswers(texts);
        timer = setTimeout(() => scrambleUntil(Date.now() + REVERSE_SCRAMBLE_MS), REVERSE_HOLD_MS);
      }, 0);
    } else {
      timer = setTimeout(() => setReverseAnimatedAnswers(null), 0);
    }

    return () => clearTimeout(timer);
  }, [activeSabotage, answersKey]);

  return { reverseAnimatedAnswers };
}
