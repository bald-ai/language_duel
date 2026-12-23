"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { reportDuelError } from "./duelErrors";

/** Stops the duel for both players, then returns home. Stays put if the stop fails. */
export function useExitDuel(duelId: Id<"duels">, failureMessage = "Could not exit duel") {
  const router = useRouter();
  const stopDuel = useMutation(api.duels.stopDuel);

  return useCallback(() => {
    stopDuel({ duelId })
      .then(() => router.push("/"))
      .catch(reportDuelError(failureMessage));
  }, [duelId, failureMessage, router, stopDuel]);
}
