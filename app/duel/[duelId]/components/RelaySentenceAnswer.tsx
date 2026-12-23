"use client";

import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { ThemeColors } from "@/lib/appearance";
import type { DuelRole } from "@/lib/duelRole";
import { SENTENCE_RELAY_TIMEOUT_MS } from "@/lib/themes/sentenceConstants";
import type { RelaySafeDuel, RelayServedQuestion } from "../hooks/relaySessionTypes";
import { useRelayCountdown } from "../hooks/useRelayCountdown";
import { useSentenceBuild } from "../hooks/useSentenceBuild";
import { getConfirmButtonStyle, relayFooterButtonClass } from "./duelViewStyles";
import { SentenceBuildBoard } from "./SentenceBuildBoard";
import { SentenceListenButton } from "./SentenceListenButton";

interface RelaySentenceAnswerProps {
  duel: RelaySafeDuel;
  served: Extract<RelayServedQuestion, { kind: "sentence" }>;
  answerer: DuelRole;
  amAnswerer: boolean;
  showFeedback: boolean;
  active: boolean;
  startedAt: number | undefined;
  onTimeout: () => void;
  onAdvance: () => void;
  isLastItem: boolean;
  index: number;
  total: number;
  themeName: string;
  theirName: string;
  colors: ThemeColors;
}

/**
 * The answerer builds the assigned sentence while the picker watches the same
 * board fill. Remounted per assigned position by the parent.
 */
export function RelaySentenceAnswer({
  duel,
  served,
  answerer,
  amAnswerer,
  showFeedback,
  active,
  startedAt,
  onTimeout,
  onAdvance,
  isLastItem,
  index,
  total,
  themeName,
  theirName,
  colors,
}: RelaySentenceAnswerProps) {
  const tap = useMutation(api.relayDuel.relaySentenceTap);
  const removeLast = useMutation(api.relayDuel.relaySentenceRemoveLast);
  const reset = useMutation(api.relayDuel.relaySentenceReset);
  const confirm = useMutation(api.relayDuel.relaySentenceConfirm);
  const duelId = duel._id;

  const secondsLeft = useRelayCountdown(active, startedAt, SENTENCE_RELAY_TIMEOUT_MS, onTimeout);

  // Both players read the ANSWERER's progress row, so the picker watches the
  // tiles land in real time.
  const placedTileIndices =
    duel.sentenceProgress?.find(
      (row) => row.questionIndex === duel.relayAssignedIndex && row.role === answerer,
    )?.placedTileIndices ?? [];
  const locked = !amAnswerer || showFeedback;

  const build = useSentenceBuild({
    placedTileIndices,
    locked,
    placeTile: (tileIndex) => tap({ duelId, tileIndex }),
    removeLastTile: () => removeLast({ duelId }),
    clearTiles: () => reset({ duelId }),
    checkSentence: () => confirm({ duelId }),
  });

  return (
    <SentenceBuildBoard
      roundLabel={`${amAnswerer ? `from ${theirName}` : `to ${theirName}`} · Round ${index} of ${total}`}
      themeName={themeName}
      englishPrompt={served.englishPrompt}
      tilePool={served.tilePool}
      tileMeanings={served.tileMeanings}
      placedTileIndices={placedTileIndices}
      secondsLeft={secondsLeft ?? 0}
      showTimer={!showFeedback}
      locked={locked}
      showActions={amAnswerer && !showFeedback}
      {...build}
      belowActions={
        <RelaySentenceFooter
          duel={duel}
          served={served}
          amAnswerer={amAnswerer}
          showFeedback={showFeedback}
          theirName={theirName}
          colors={colors}
          onAdvance={onAdvance}
          isLastItem={isLastItem}
        />
      }
    />
  );
}

type FooterProps = Pick<
  RelaySentenceAnswerProps,
  | "duel"
  | "served"
  | "amAnswerer"
  | "showFeedback"
  | "theirName"
  | "colors"
  | "onAdvance"
  | "isLastItem"
>;
function RelaySentenceFooter({
  duel,
  served,
  amAnswerer,
  showFeedback,
  theirName,
  colors,
  onAdvance,
  isLastItem,
}: FooterProps) {
  if (!showFeedback) {
    return amAnswerer ? null : (
      <div
        className="mt-4 text-sm"
        style={{ color: colors.text.muted }}
        data-testid="relay-watching"
      >
        {theirName} is building a sentence…
      </div>
    );
  }

  const spanishSentence = served.answerRevealedToViewer ? served.spanishSentence : undefined;
  return (
    <>
      {spanishSentence && (
        <RelaySentenceReveal duel={duel} spanishSentence={spanishSentence} colors={colors} />
      )}
      {amAnswerer && (
        <button
          className={relayFooterButtonClass}
          style={getConfirmButtonStyle(colors, false)}
          onClick={onAdvance}
          data-testid="relay-continue"
        >
          {isLastItem ? "See Results" : "Continue"}
        </button>
      )}
    </>
  );
}

function RelaySentenceReveal({
  duel,
  spanishSentence,
  colors,
}: Pick<FooterProps, "duel" | "colors"> & { spanishSentence: string }) {
  const position = duel.relayAssignedIndex;
  const sessionItem =
    position === undefined ? undefined : duel.sessionItems[duel.itemOrder[position]];

  return (
    <>
      <div
        className="mt-5 w-full max-w-md rounded-xl border-2 p-3 text-center text-sm font-semibold shadow"
        style={{
          borderColor: colors.status.success.dark,
          backgroundColor: colors.status.success.DEFAULT,
          color: "#fff",
        }}
        data-testid="relay-sentence-feedback"
      >
        Correct: {spanishSentence}
      </div>
      {sessionItem?.kind === "sentence" && (
        <SentenceListenButton
          audioKey={`relay-sentence-${duel._id}-${position}`}
          spanishSentence={spanishSentence}
          sessionItem={sessionItem}
          className="mt-3"
          dataTestId="relay-sentence-listen"
        />
      )}
    </>
  );
}
