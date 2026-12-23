"use client";

import { useCallback, type RefObject } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { HintType } from "@/lib/hintPool/types";
import type { SabotageEffect } from "@/lib/sabotage/types";
import { isExpectedDuelRaceError, reportDuelError } from "./duelErrors";

interface DuelActionsArgs {
  duelId: Id<"duels">;
  setIsLocked: (value: boolean) => void;
  lockedAnswerRef: RefObject<string | null>;
}

/** Every write a word round can make, with failures reported to the player. */
export function useDuelActions({ duelId, setIsLocked, lockedAnswerRef }: DuelActionsArgs) {
  const answer = useMutation(api.gameplay.answerDuel);
  const timeoutAnswer = useMutation(api.gameplay.timeoutAnswer);
  const requestHint = useMutation(api.hints.requestHint);
  const acceptHint = useMutation(api.hints.acceptHint);
  const eliminateOption = useMutation(api.hints.eliminateOption);
  const fireHint = useMutation(api.hintPool.fireHint);
  const sendSabotage = useMutation(api.sabotage.sendSabotage);

  const submitAnswer = async (selectedAnswer: string, questionIndex: number) => {
    lockedAnswerRef.current = selectedAnswer;
    setIsLocked(true);
    try {
      await answer({ duelId, selectedAnswer, questionIndex });
    } catch (error) {
      if (isExpectedDuelRaceError(error)) return;
      reportDuelError("Failed to submit answer")(error);
      setIsLocked(false);
      lockedAnswerRef.current = null;
    }
  };

  // Stable, because the question timer restarts whenever its callback changes.
  const submitTimeoutAnswer = useCallback(
    async (questionIndex: number) => {
      try {
        await timeoutAnswer({ duelId, questionIndex });
      } catch (error) {
        if (!isExpectedDuelRaceError(error)) reportDuelError("Could not record the timeout")(error);
      }
    },
    [duelId, timeoutAnswer]
  );

  return {
    submitAnswer,
    submitTimeoutAnswer,
    requestHint: () => {
      requestHint({ duelId }).catch(reportDuelError("Failed to request hint"));
    },
    acceptHint: () => {
      acceptHint({ duelId }).catch(reportDuelError("Failed to accept hint"));
    },
    eliminateOption: (option: string) => {
      eliminateOption({ duelId, option }).catch(reportDuelError("Failed to eliminate option"));
    },
    fireHint: (hintType: HintType) => {
      fireHint({ duelId, hintType }).catch(reportDuelError("Failed to use hint"));
    },
    sendSabotage: (effect: SabotageEffect) => {
      sendSabotage({ duelId, effect }).catch(reportDuelError("Failed to send sabotage"));
    },
  };
}
