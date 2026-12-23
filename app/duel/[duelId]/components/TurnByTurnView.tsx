"use client";

import type { ReactNode } from "react";
import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { TBT_BOARD_ROLE } from "@/lib/duel/tbtEngine";
import { otherRole, type DuelRole } from "@/lib/duelRole";
import { formatVisibleUser } from "@/lib/userDisplay";
import { reportDuelError } from "../hooks/duelErrors";
import {
  isSentenceQuestion,
  type ViewerSafeDuelQuestion,
  type ViewerSafeSentenceQuestion,
} from "../hooks/duelSessionTypes";
import type { DuelPlayerSummary } from "../hooks/duelViewModelHelpers";
import { useExitDuel } from "../hooks/useExitDuel";
import { useTbtQuestionClock } from "../hooks/useTbtQuestionClock";
import { DuelShell } from "./DuelShell";
import { SentenceBuildBoard } from "./SentenceBuildBoard";

interface TurnByTurnViewProps {
  duel: Doc<"duels">;
  viewerRole: DuelRole;
  challenger: DuelPlayerSummary | null;
  opponent: DuelPlayerSummary | null;
}

/**
 * Tag Team: both players share one sentence board and take turns placing the
 * next tile. A finished sentence scores for both, so there is no winner. The
 * reveal between sentences is `CrossKindTransitionView`, routed by `DuelSession`.
 */
export function TurnByTurnView({
  duel,
  viewerRole,
  challenger,
  opponent,
}: TurnByTurnViewProps) {
  const colors = useAppearanceColors();
  const router = useRouter();
  const tap = useMutation(api.tbtDuel.tbtTap);
  const exitDuel = useExitDuel(duel._id);

  const isCompleted = duel.status === "completed";
  const question = duel.duelQuestions[duel.currentItemIndex] as ViewerSafeDuelQuestion | undefined;

  // Both scores move together, so either one is "sentences the pair built".
  const built = duel.challengerScore;

  const participants = { challenger, opponent };
  const myName = formatVisibleUser(participants[viewerRole], "You");
  const partnerName = formatVisibleUser(participants[otherRole(viewerRole)], "Your partner");
  const secondsLeft = useTbtQuestionClock(duel);

  const handleTap = (tileIndex: number) => {
    tap({ duelId: duel._id, tileIndex }).catch(reportDuelError("Could not place tile"));
  };

  const renderShell = (body: ReactNode) => (
    <DuelShell
      myName={myName}
      theirName={partnerName}
      myScore={built}
      theirScore={built}
      livesRemaining={duel.livesRemaining}
      onExit={isCompleted ? undefined : exitDuel}
      dataTestIdExit="tbt-exit"
    >
      {body}
    </DuelShell>
  );

  if (isCompleted) {
    return renderShell(
      <div
        className="flex-1 flex flex-col items-center justify-center px-4 py-8 text-center"
        style={{ gap: 16, color: colors.text.DEFAULT }}
      >
        <div style={{ fontSize: 56 }}>🎉</div>
        <h2 style={{ fontSize: 24, fontWeight: 700 }}>Nice teamwork!</h2>
        <p style={{ color: colors.text.muted }}>
          You built {built} sentence{built === 1 ? "" : "s"} together.
        </p>
        <button
          type="button"
          onClick={() => router.push("/")}
          style={{
            marginTop: 8,
            padding: "10px 24px",
            borderRadius: 9999,
            border: "none",
            cursor: "pointer",
            fontWeight: 600,
            backgroundColor: colors.primary.DEFAULT,
            color: colors.background.DEFAULT,
          }}
        >
          Back to Home
        </button>
      </div>,
    );
  }

  if (!question || !isSentenceQuestion(question)) {
    return renderShell(
      <div
        className="flex-1 flex items-center justify-center"
        style={{ color: colors.text.muted }}
      >
        Loading…
      </div>,
    );
  }

  if (!duel.tbtTurn) {
    return renderShell(
      <div
        className="flex-1 flex items-center justify-center px-4 text-center"
        style={{ color: colors.text.muted }}
        data-testid="tbt-state-error"
      >
        Tag Team duel is missing turn data.
      </div>,
    );
  }

  return renderShell(
    <TbtSentenceBoard
      duel={duel}
      question={question}
      viewerRole={viewerRole}
      partnerName={partnerName}
      secondsLeft={secondsLeft}
      onTap={handleTap}
    />,
  );
}

function TbtSentenceBoard({
  duel,
  question,
  viewerRole,
  partnerName,
  secondsLeft,
  onTap,
}: {
  duel: Doc<"duels">;
  question: ViewerSafeSentenceQuestion;
  viewerRole: TurnByTurnViewProps["viewerRole"];
  partnerName: string;
  secondsLeft: number;
  onTap: (tileIndex: number) => void;
}) {
  const questionIndex = duel.currentItemIndex;
  const total = duel.duelQuestions.length;
  const myTurn = duel.tbtTurn === viewerRole;
  const { placedTileIndices, correctnessMask } = sharedBoardProgress(duel);

  // The sentence question carries no theme label — it lives on the matching
  // session item. Read its typed display label.
  const sessionItem = duel.sessionItems[duel.itemOrder[questionIndex]];
  if (!sessionItem) throw new Error("Turn-by-turn round is missing its session item");

  return (
    <SentenceBuildBoard
      roundLabel={`Sentence ${questionIndex + 1} of ${total}`}
      themeName={sessionItem.themeName}
      englishPrompt={question.englishPrompt}
      tilePool={question.tilePool}
      tileMeanings={question.tileMeanings}
      placedTileIndices={placedTileIndices}
      correctnessMask={correctnessMask}
      lastWrongTileIndex={duel.tbtLastWrongTileIndex ?? null}
      secondsLeft={secondsLeft}
      locked={!myTurn}
      showActions={false}
      onTileClick={onTap}
      belowActions={
        <TbtTurnBanner
          myTurn={myTurn}
          partnerName={partnerName}
          built={duel.challengerScore}
          total={total}
        />
      }
    />
  );
}

function TbtTurnBanner({
  myTurn,
  partnerName,
  built,
  total,
}: {
  myTurn: boolean;
  partnerName: string;
  built: number;
  total: number;
}) {
  const colors = useAppearanceColors();
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 4,
        marginTop: 12,
        textAlign: "center",
      }}
    >
      <div
        style={{
          fontWeight: 700,
          color: myTurn ? colors.primary.DEFAULT : colors.text.muted,
        }}
      >
        {myTurn ? "Your turn — place the next tile" : `${partnerName}'s turn…`}
      </div>
      <div style={{ fontSize: 13, color: colors.text.muted }}>
        Built together: {built} of {total}
      </div>
    </div>
  );
}

function sharedBoardProgress(duel: Doc<"duels">) {
  const questionIndex = duel.currentItemIndex;
  const sharedRow = (duel.sentenceProgress ?? []).find(
    (row) => row.questionIndex === questionIndex && row.role === TBT_BOARD_ROLE,
  );
  const placedTileIndices = sharedRow?.placedTileIndices ?? [];

  // Every placed tile is correct by construction: a wrong tap places nothing
  // and just passes the turn. So mark them all correct and let the board paint
  // them green (this also drops the PvP "peel back" red highlight on the last
  // tile, which has no meaning here).
  const correctnessMask = placedTileIndices.map(() => true);

  return { placedTileIndices, correctnessMask };
}
