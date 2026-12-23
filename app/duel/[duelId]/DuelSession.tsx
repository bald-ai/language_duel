"use client";

import { useState } from "react";
import type { Doc } from "@/convex/_generated/dataModel";
import type { DuelRole } from "@/lib/duelRole";
import { CrossKindTransitionView } from "./components/CrossKindTransitionView";
import { DuelView } from "./components/DuelView";
import { RelayDuelView } from "./components/RelayDuelView";
import { SentenceRoundView } from "./components/SentenceRoundView";
import { TurnByTurnView } from "./components/TurnByTurnView";
import {
  isSentenceQuestion,
  type ViewerSafeDuelQuestion,
} from "./hooks/duelSessionTypes";
import type { DuelPlayerSummary } from "./hooks/duelViewModelHelpers";
import type { RelaySafeDuel } from "./hooks/relaySessionTypes";
import { useCrossKindRoundTransition } from "./hooks/useCrossKindRoundTransition";
import { useDuelSessionViewModel } from "./hooks/useDuelSessionViewModel";

interface DuelSessionProps {
  duel: Doc<"duels">;
  challenger: DuelPlayerSummary | null;
  opponent: DuelPlayerSummary | null;
  viewerRole: DuelRole;
}

/** Picks the screen for a duel. Each branch is its own component, so no hook is conditional. */
export default function DuelSession(props: DuelSessionProps) {
  return props.duel.duelMode === "relay" ? (
    <RelayDuelView {...props} duel={props.duel as RelaySafeDuel} />
  ) : (
    <SharedRoundSession {...props} />
  );
}

/** Every mode except relay moves both players through the same questions together. */
function SharedRoundSession(props: DuelSessionProps) {
  const { duel } = props;
  // Kept here because word rounds remount after every sentence round.
  const [startedAt] = useState(() => Date.now());
  // Swapping views unmounts the finished round, so its reveal needs its own
  // screen. Word to word stays inside `useDuelPhaseState`.
  const roundTransition = useCrossKindRoundTransition(duel);
  if (roundTransition) return <CrossKindTransitionView {...props} {...roundTransition} />;
  if (duel.duelMode === "tbt") return <TurnByTurnView {...props} />;

  const question = duel.duelQuestions[duel.currentItemIndex] as ViewerSafeDuelQuestion | undefined;
  const sessionItem = duel.sessionItems[duel.itemOrder[duel.currentItemIndex]];

  // Completed duels always use the word view, which owns the final results.
  if (
    duel.status !== "completed" &&
    isSentenceQuestion(question) &&
    sessionItem?.kind === "sentence"
  ) {
    return <SentenceRoundView {...props} sessionItem={sessionItem} question={question} />;
  }

  return <WordDuelSession {...props} startedAt={startedAt} />;
}

function WordDuelSession(props: DuelSessionProps & { startedAt: number }) {
  return <DuelView {...useDuelSessionViewModel(props)} />;
}
