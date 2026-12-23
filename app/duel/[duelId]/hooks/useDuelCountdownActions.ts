"use client";

import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { isSelfDuel } from "@/lib/duel/selfDuel";
import { reportDuelError } from "./duelErrors";

/** Shared pause, resume and skip controls for the countdown between questions. */
export function useDuelCountdownActions(
  duel: Pick<Doc<"duels">, "_id" | "challengerId" | "opponentId">
) {
  const duelId = duel._id;
  const pause = useMutation(api.gameplay.pauseCountdown);
  const requestUnpause = useMutation(api.gameplay.requestUnpauseCountdown);
  const confirmUnpause = useMutation(api.gameplay.confirmUnpauseCountdown);
  const skip = useMutation(api.gameplay.skipCountdown);

  const onPause = () => {
    pause({ duelId }).catch(reportDuelError("Failed to pause countdown"));
  };
  const onRequestUnpause = () => {
    requestUnpause({ duelId }).catch(reportDuelError("Failed to request countdown resume"));
  };
  const onConfirmUnpause = () => {
    confirmUnpause({ duelId }).catch(reportDuelError("Failed to resume countdown"));
  };
  const onSkip = () => {
    skip({ duelId }).catch(reportDuelError("Failed to skip countdown"));
  };

  return {
    onPause,
    // A self-duel has no opponent to confirm the resume, so one click resumes it.
    onRequestUnpause: isSelfDuel(duel) ? onConfirmUnpause : onRequestUnpause,
    onConfirmUnpause,
    onSkip,
  };
}
