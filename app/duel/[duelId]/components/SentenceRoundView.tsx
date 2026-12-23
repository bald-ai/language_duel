"use client";

import type { Doc } from "@/convex/_generated/dataModel";
import { forRole, type DuelRole } from "@/lib/duelRole";
import type {
  SentenceBoardQuestion,
  ViewerSafeSentenceSessionItem,
} from "../hooks/duelSessionTypes";
import { deriveScoreNames, type DuelPlayerSummary } from "../hooks/duelViewModelHelpers";
import { useExitDuel } from "../hooks/useExitDuel";
import { DuelShell } from "./DuelShell";
import { SentenceBoard } from "./SentenceBoard";

interface SentenceRoundViewProps {
  duel: Doc<"duels">;
  challenger: DuelPlayerSummary | null;
  opponent: DuelPlayerSummary | null;
  viewerRole: DuelRole;
  sessionItem: ViewerSafeSentenceSessionItem;
  question: SentenceBoardQuestion;
}

/** A sentence round where each player builds their own copy (PvE, PvP and self-duels). */
export function SentenceRoundView({
  duel,
  challenger,
  opponent,
  viewerRole,
  sessionItem,
  question,
}: SentenceRoundViewProps) {
  const exitDuel = useExitDuel(duel._id);
  const { myScore, theirScore } = forRole(duel, viewerRole);
  const { myName, theirName } = deriveScoreNames(viewerRole, challenger, opponent);

  return (
    <DuelShell
      myName={myName}
      theirName={theirName}
      myScore={myScore}
      theirScore={theirScore}
      livesRemaining={duel.livesRemaining}
      onExit={exitDuel}
      dataTestIdExit="sentence-exit"
    >
      <SentenceBoard
        key={duel.currentItemIndex}
        duel={duel}
        question={question}
        sessionItem={sessionItem}
        viewerRole={viewerRole}
      />
    </DuelShell>
  );
}
