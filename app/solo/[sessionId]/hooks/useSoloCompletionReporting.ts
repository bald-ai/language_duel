"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { getErrorMessage } from "@/lib/errors";
import { getMasteredSoloItemIndex, type SoloSessionState } from "@/lib/soloPracticeRuntime";

interface UseSoloCompletionReportingParams {
  soloPracticeSessionId: string | null;
  spacedRepetitionStep: number | null;
  isBossPractice: boolean;
  session: SoloSessionState;
  /** The base correct-answer handler from {@link useSoloSession}. */
  handleCorrect: () => void;
}

/**
 * Saves boss and spaced-repetition practice progress: each mastered item, then
 * the finished session once every mastery write has settled. Plain theme
 * practice has no saved session, so nothing is reported.
 */
export function useSoloCompletionReporting({
  soloPracticeSessionId: sessionIdParam,
  spacedRepetitionStep,
  isBossPractice,
  session,
  handleCorrect,
}: UseSoloCompletionReportingParams): { handleCorrectWithProgress: () => void } {
  const completeRepetition = useMutation(api.weeklyGoalRepetitions.completeRepetitionSoloPractice);
  const recordMastery = useMutation(api.weeklyGoalRepetitions.recordRepetitionSoloMastery);
  const completeBoss = useMutation(api.weeklyGoals.completeBossSoloPractice);

  const soloPracticeSessionId = sessionIdParam as Id<"soloPracticeSessions"> | null;
  const hasReportedCompletionRef = useRef(false);
  const reportedItemsRef = useRef<Set<number>>(new Set());
  const [pendingMasteryWrites, setPendingMasteryWrites] = useState(0);

  const { currentItemIndex, itemStates, questionLevel, completed } = session;

  const handleCorrectWithProgress = useCallback(() => {
    handleCorrect();

    const itemIndex = getMasteredSoloItemIndex({ currentItemIndex, itemStates, questionLevel });
    const reportedItems = reportedItemsRef.current;
    if (
      !soloPracticeSessionId ||
      spacedRepetitionStep === null ||
      itemIndex === null ||
      reportedItems.has(itemIndex)
    ) {
      return;
    }

    reportedItems.add(itemIndex);
    setPendingMasteryWrites((count) => count + 1);
    recordMastery({ soloPracticeSessionId, itemIndex })
      .catch(() => reportedItems.delete(itemIndex))
      .finally(() => setPendingMasteryWrites((count) => count - 1));
  }, [
    handleCorrect,
    recordMastery,
    currentItemIndex,
    itemStates,
    questionLevel,
    soloPracticeSessionId,
    spacedRepetitionStep,
  ]);

  useEffect(() => {
    if (!soloPracticeSessionId || !completed || hasReportedCompletionRef.current) return;

    const reportCompletion = (save: Promise<unknown>, failureMessage: string) => {
      hasReportedCompletionRef.current = true;
      save.catch((error) => {
        hasReportedCompletionRef.current = false;
        toast.error(getErrorMessage(error, failureMessage));
      });
    };

    if (isBossPractice) {
      reportCompletion(completeBoss({ soloPracticeSessionId }), "Could not save boss progress");
    } else if (spacedRepetitionStep !== null && pendingMasteryWrites === 0) {
      reportCompletion(
        completeRepetition({ soloPracticeSessionId, completedStep: spacedRepetitionStep }).then(
          ({ advanced }) => {
            if (advanced) return;
            toast.error(
              "Practice finished, but your repetition progress could not be saved. Please try again from the repetition board."
            );
          }
        ),
        "Could not save practice progress"
      );
    }
  }, [
    soloPracticeSessionId,
    completed,
    isBossPractice,
    spacedRepetitionStep,
    pendingMasteryWrites,
    completeBoss,
    completeRepetition,
  ]);

  return { handleCorrectWithProgress };
}
