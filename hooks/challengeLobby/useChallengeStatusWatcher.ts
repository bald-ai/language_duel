import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { toast } from "sonner";

/** Opens the duel once the opponent accepts, and stops waiting on any final answer. */
export function useChallengeStatusWatcher(
  waitingChallengeId: Id<"challenges"> | null,
  stopWaiting: () => void
) {
  const router = useRouter();
  const challenge = useQuery(
    api.challenges.getChallenge,
    waitingChallengeId ? { challengeId: waitingChallengeId } : "skip"
  )?.challenge;

  useEffect(() => {
    if (!challenge) return;

    if (challenge.status === "accepted" && challenge.duelId) {
      router.push(`/duel/${challenge.duelId}`);
      stopWaiting();
    } else if (challenge.status === "declined" || challenge.status === "cancelled") {
      if (challenge.status === "declined") toast.error("Your challenge was declined");
      stopWaiting();
    }
  }, [challenge, router, stopWaiting]);
}
