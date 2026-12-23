"use client";

import type { ThemeColors } from "@/lib/appearance";
import type { DuelPhase } from "@/lib/duel/phase";
import type { DuelMode } from "@/lib/duelMode";
import { FinalResultsPanel } from "@/app/game/components/duel/FinalResultsPanel";
import { HintSystemUI } from "@/app/game/components/duel/HintSystemUI";
import { HintPoolUI, WORD_HINT_BUTTONS } from "./HintPoolUI";
import { SabotageSystemUI } from "./SabotageSystemUI";
import { buildDuelViewStyles, getConfirmButtonStyle } from "./duelViewStyles";
import type { DuelViewProps } from "./DuelView";

interface DuelFooterProps {
  status: string;
  duelMode: DuelMode;
  phase: DuelPhase;
  isRoundOver: boolean;
  answers: DuelViewProps["answers"];
  hints: DuelViewProps["hints"];
  sabotage: DuelViewProps["sabotage"];
  score: DuelViewProps["score"];
  actions: DuelViewProps["actions"];
  duelDuration: number;
  colors: ThemeColors;
}

/**
 * The persistent bottom action bar: Confirm, the hint pool (PvE) or sabotage /
 * cooperative-hint controls (PvP), the waiting indicator, and the final results.
 */
export function DuelFooter({
  status,
  duelMode,
  phase,
  isRoundOver,
  answers,
  hints,
  sabotage,
  score,
  actions,
  duelDuration,
  colors,
}: DuelFooterProps) {
  const styles = buildDuelViewStyles(colors);
  const isAnsweringRound = phase === "answering" && !isRoundOver;

  return (
    <footer
      className="flex-shrink-0 flex flex-col items-center gap-2 w-full px-4 py-3 pb-[max(0.75rem,var(--sab))] md:pb-4 border-t"
      style={styles.subtleBorder}
    >
      {/* Confirm Button */}
      {!answers.hasAnswered && isAnsweringRound && (
        <DuelConfirmButton answers={answers} onConfirm={actions.onConfirmAnswer} colors={colors} />
      )}

      {isAnsweringRound && (
        <DuelRoundTools
          status={status}
          duelMode={duelMode}
          answers={answers}
          hints={hints}
          sabotage={sabotage}
          actions={actions}
        />
      )}

      {/* Waiting message */}
      {answers.hasAnswered && isAnsweringRound && !hints.theyRequestedHint && (
        <div
          className="font-medium animate-pulse px-3 sm:px-4 py-1 rounded-full backdrop-blur-sm border text-sm sm:text-base"
          style={styles.waitingMessage}
        >
          Waiting for opponent...
        </div>
      )}

      {/* Final Results - shown at end, no separate screen */}
      {status === "completed" && (
        <FinalResultsPanel
          myName={score.myName}
          theirName={score.theirName}
          myScore={score.myScore}
          theirScore={score.theirScore}
          onBackToHome={actions.onBackToHome}
          duelDuration={duelDuration}
          dataTestIdBack="duel-back-home"
          bossType={score.bossType}
          livesRemaining={score.livesRemaining}
          livesTotal={score.livesTotal}
        />
      )}
    </footer>
  );
}

function DuelRoundTools({
  status, duelMode, answers, hints, sabotage, actions,
}: Pick<DuelFooterProps, "status" | "duelMode" | "answers" | "hints" | "sabotage" | "actions">) {
  if (duelMode === "pve") {
    return (
      <HintPoolUI
        buttons={WORD_HINT_BUTTONS}
        usedHints={hints.pool.usedHints}
        currentQuestionHintFired={hints.pool.currentQuestionHintFired}
        onFireHint={actions.onFireHint}
      />
    );
  }

  return (
    <>
      <HintSystemUI
        canRequestHint={hints.canRequestHint}
        iRequestedHint={hints.iRequestedHint}
        theyRequestedHint={hints.theyRequestedHint}
        hintAccepted={hints.hintAccepted}
        canAcceptHint={hints.canAcceptHint}
        isHintProvider={hints.isHintProvider}
        hasAnswered={answers.hasAnswered}
        eliminatedOptionsCount={hints.eliminatedOptionsCount}
        onRequestHint={actions.onRequestHint}
        onAcceptHint={actions.onAcceptHint}
        dataTestIdBase="duel-hint"
      />
      {status === "active" && (
        <SabotageSystemUI
          sabotagesRemaining={sabotage.sabotagesRemaining}
          disabled={
            (answers.isLocked && !answers.hasAnswered) ||
            answers.opponentHasAnswered ||
            sabotage.hasSentSabotageThisQuestion
          }
          onSendSabotage={actions.onSendSabotage}
          dataTestIdBase="duel-sabotage"
        />
      )}
    </>
  );
}

function DuelConfirmButton({ answers, onConfirm, colors }: {
  answers: DuelFooterProps["answers"];
  onConfirm: DuelFooterProps["actions"]["onConfirmAnswer"];
  colors: ThemeColors;
}) {
  const confirmDisabled = !answers.selectedAnswer || answers.isLocked;
  return (
    <button
      className="w-full rounded-xl px-6 sm:px-10 py-2.5 sm:py-3 font-bold text-base sm:text-lg shadow-2xl disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-95 border-b-4 hover:brightness-110"
      style={getConfirmButtonStyle(colors, confirmDisabled)}
      disabled={confirmDisabled}
      onClick={onConfirm}
      data-testid="duel-confirm"
    >
      Confirm Answer
    </button>
  );
}
