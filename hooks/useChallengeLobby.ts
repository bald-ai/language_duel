"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { isSelfDuelSelection } from "@/lib/challengeLobby/isSelfDuelSelection";
import { useSoloPracticeLauncher } from "./useSoloPracticeLauncher";
import { useChallengeActions } from "./challengeLobby/useChallengeActions";
import { useChallengeData } from "./challengeLobby/useChallengeData";
import { useChallengeModals } from "./challengeLobby/useChallengeModals";
import { useChallengeStatusWatcher } from "./challengeLobby/useChallengeStatusWatcher";
import type { CreateChallengeOptions } from "./challengeLobby/types";

export function useChallengeLobby() {
  const router = useRouter();
  const acceptChallenge = useMutation(api.challenges.acceptChallenge);
  const createSelfDuel = useMutation(api.challenges.createSelfDuel);
  const [hasRequestedChallengeData, setHasRequestedChallengeData] = useState(false);
  const [isJoiningDuel, setIsJoiningDuel] = useState(false);

  const { users, themes, pendingChallenges, viewer } = useChallengeData(hasRequestedChallengeData);
  const {
    showSoloPracticeModal, showChallengeModal, showWaitingModal, initialChallengeOpponentId,
    openSoloPracticeModal, openChallengeModal, openWaitingModal, closeModal,
  } = useChallengeModals();
  const {
    waitingChallengeId, isCreatingChallenge, isCancellingChallenge,
    handleCreateChallenge, handleDeclineChallenge, handleCancelWaiting, stopWaiting,
  } = useChallengeActions({ onChallengeCreated: openWaitingModal, onWaitingEnded: closeModal });
  useChallengeStatusWatcher(waitingChallengeId, stopWaiting);

  const joinDuel = useCallback(
    async (startDuel: () => Promise<{ duelId: Id<"duels"> }>, failureMessage: string) => {
      setIsJoiningDuel(true);
      try {
        const { duelId } = await startDuel();
        router.push(`/duel/${duelId}`);
      } catch (error) {
        console.error(`${failureMessage}:`, error);
        toast.error(`${failureMessage}. Please try again.`);
      } finally {
        setIsJoiningDuel(false);
      }
    },
    [router]
  );

  const handleAcceptChallenge = useCallback(
    (challengeId: Id<"challenges">) =>
      joinDuel(() => acceptChallenge({ challengeId }), "Failed to accept challenge"),
    [acceptChallenge, joinDuel]
  );

  const handleCreateChallengeOrSelfDuel = useCallback(
    async (options: CreateChallengeOptions) => {
      if (!isSelfDuelSelection(viewer, options.opponentId)) {
        await handleCreateChallenge(options);
        return;
      }
      closeModal();
      const { themeIds, duelDifficultyPreset } = options;
      await joinDuel(() => createSelfDuel({ themeIds, duelDifficultyPreset }), "Failed to start duel");
    },
    [closeModal, createSelfDuel, handleCreateChallenge, joinDuel, viewer]
  );

  const handleContinueSoloPractice = useSoloPracticeLauncher(closeModal);

  const navigateToThemes = useCallback(() => {
    closeModal();
    router.push("/themes");
  }, [router, closeModal]);

  return {
    users,
    themes,
    pendingChallenges,
    viewer,

    showSoloPracticeModal,
    showChallengeModal,
    showWaitingModal,
    initialChallengeOpponentId,
    isJoiningDuel,
    isCreatingChallenge,
    isCancellingChallenge,

    openSoloPracticeModal: useCallback(() => {
      setHasRequestedChallengeData(true);
      openSoloPracticeModal();
    }, [openSoloPracticeModal]),
    openChallengeModal: useCallback((initialOpponentId?: Id<"users">) => {
      setHasRequestedChallengeData(true);
      openChallengeModal(initialOpponentId);
    }, [openChallengeModal]),
    closeModal,

    handleCreateChallenge: handleCreateChallengeOrSelfDuel,
    handleAcceptChallenge,
    handleDeclineChallenge,
    handleCancelWaiting,
    handleContinueSoloPractice,
    navigateToThemes,
  };
}
