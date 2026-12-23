import { useCallback, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { toast } from "sonner";
import type { CreateChallengeOptions } from "./types";

interface UseChallengeActionsOptions {
  onChallengeCreated: () => void;
  onWaitingEnded: () => void;
}

/** Sends, declines and cancels challenges, and tracks the one waiting for an answer. */
export function useChallengeActions({
  onChallengeCreated,
  onWaitingEnded,
}: UseChallengeActionsOptions) {
  const createChallenge = useMutation(api.challenges.createChallenge);
  const declineChallenge = useMutation(api.challenges.declineChallenge);
  const cancelChallenge = useMutation(api.challenges.cancelChallenge);

  const [isCreatingChallenge, setIsCreatingChallenge] = useState(false);
  const [isCancellingChallenge, setIsCancellingChallenge] = useState(false);
  const [waitingChallengeId, setWaitingChallengeId] = useState<Id<"challenges"> | null>(null);

  const handleCreateChallenge = useCallback(
    async ({ opponentId, themeIds, duelDifficultyPreset, duelMode }: CreateChallengeOptions) => {
      setIsCreatingChallenge(true);
      try {
        setWaitingChallengeId(
          await createChallenge({ opponentId, themeIds, duelDifficultyPreset, duelMode })
        );
        onChallengeCreated();
        toast.success("Challenge sent!");
      } catch (error) {
        console.error("Failed to create challenge:", error);
        toast.error("Failed to send challenge. Please try again.");
      } finally {
        setIsCreatingChallenge(false);
      }
    },
    [createChallenge, onChallengeCreated]
  );

  const handleDeclineChallenge = useCallback(
    async (challengeId: Id<"challenges">) => {
      try {
        await declineChallenge({ challengeId });
        toast.success("Challenge declined");
      } catch (error) {
        console.error("Failed to decline challenge:", error);
        toast.error("Failed to decline challenge. Please try again.");
      }
    },
    [declineChallenge]
  );

  const stopWaiting = useCallback(() => {
    setWaitingChallengeId(null);
    onWaitingEnded();
  }, [onWaitingEnded]);

  const handleCancelWaiting = useCallback(async () => {
    if (waitingChallengeId) {
      setIsCancellingChallenge(true);
      try {
        await cancelChallenge({ challengeId: waitingChallengeId });
        toast.success("Challenge cancelled");
      } catch (error) {
        console.error("Failed to cancel challenge:", error);
        toast.error("Failed to cancel challenge");
      } finally {
        setIsCancellingChallenge(false);
      }
    }
    stopWaiting();
  }, [waitingChallengeId, cancelChallenge, stopWaiting]);

  return {
    waitingChallengeId,
    isCreatingChallenge,
    isCancellingChallenge,
    handleCreateChallenge,
    handleDeclineChallenge,
    handleCancelWaiting,
    stopWaiting,
  };
}
