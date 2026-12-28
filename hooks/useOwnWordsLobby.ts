"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { DuelDifficultyPreset } from "@/lib/difficultyUtils";
import { getErrorMessage } from "@/lib/errors";
import type { LearningLanguage } from "@/lib/languages";
import { useChallengeData } from "./challengeLobby/useChallengeData";
import { useChallengeStatusWatcher } from "./challengeLobby/useChallengeStatusWatcher";

export interface CreateOwnWordsChallengeOptions {
  opponentId: Id<"users">;
  language: LearningLanguage;
  themeIds: Id<"themes">[];
  duelDifficultyPreset: DuelDifficultyPreset;
}

type OwnWordsScreen =
  | { name: "closed" }
  | { name: "create" }
  | { name: "invite"; challengeId: Id<"challenges"> }
  | { name: "waiting"; challengeId: Id<"challenges"> };

const CLOSED: OwnWordsScreen = { name: "closed" };

/** Everything the home screen needs to start or answer an own-words challenge. */
export function useOwnWordsLobby() {
  const router = useRouter();
  const [screen, setScreen] = useState<OwnWordsScreen>(CLOSED);
  const [isCreating, setIsCreating] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const isCreateOpen = screen.name === "create";
  const { users, viewer, themes } = useChallengeData(isCreateOpen);
  const invites = useQuery(
    api.ownWordsChallenges.getPendingOwnWordsInvites,
    isCreateOpen ? {} : "skip"
  );
  const createChallenge = useMutation(api.ownWordsChallenges.createOwnWordsChallenge);
  const cancelChallenge = useMutation(api.challenges.cancelChallenge);

  const close = useCallback(() => setScreen(CLOSED), []);
  const waitingChallengeId = screen.name === "waiting" ? screen.challengeId : null;
  useChallengeStatusWatcher({ waitingChallengeId, onAccepted: close, onDeclined: close });

  const create = async (options: CreateOwnWordsChallengeOptions) => {
    setIsCreating(true);
    try {
      const challengeId = await createChallenge(options);
      setScreen({ name: "waiting", challengeId });
      toast.success("Challenge sent!");
    } catch (error) {
      console.error("Failed to create own-words challenge:", error);
      toast.error(getErrorMessage(error, "Failed to send challenge"));
    } finally {
      setIsCreating(false);
    }
  };

  const cancelWaiting = async () => {
    if (!waitingChallengeId) return;
    setIsCancelling(true);
    try {
      await cancelChallenge({ challengeId: waitingChallengeId });
      toast.success("Challenge cancelled");
      close();
    } catch (error) {
      console.error("Failed to cancel own-words challenge:", error);
      toast.error(getErrorMessage(error, "Failed to cancel challenge"));
    } finally {
      setIsCancelling(false);
    }
  };

  return {
    screen,
    users,
    viewer,
    themes,
    invites,
    isCreating,
    isCancelling,
    openCreate: () => setScreen({ name: "create" }),
    openInvite: (challengeId: Id<"challenges">) => setScreen({ name: "invite", challengeId }),
    close,
    create,
    cancelWaiting,
    navigateToThemes: () => {
      close();
      router.push("/themes");
    },
  };
}
