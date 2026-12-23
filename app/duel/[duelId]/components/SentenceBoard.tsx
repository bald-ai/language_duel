"use client";

import { useEffect, useRef } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { forRole, type DuelRole, type DuelRoleView } from "@/lib/duelRole";
import { MAX_SABOTAGES } from "@/lib/sabotage/constants";
import { HintPoolUI, SENTENCE_HINT_BUTTONS } from "./HintPoolUI";
import { SabotageSystemUI } from "./SabotageSystemUI";
import { SentenceBuildBoard } from "./SentenceBuildBoard";
import { SentenceListenButton } from "./SentenceListenButton";
import { reportDuelError } from "../hooks/duelErrors";
import type {
  SentenceBoardQuestion,
  ViewerSafeSentenceSessionItem,
} from "../hooks/duelSessionTypes";
import { useSabotageEffect } from "../hooks/useSabotageEffect";
import { useSentenceBuild } from "../hooks/useSentenceBuild";
import { useSentenceTimer } from "../hooks/useSentenceTimer";

interface SentenceBoardProps {
  duel: Doc<"duels">;
  sessionItem: ViewerSafeSentenceSessionItem;
  question: SentenceBoardQuestion;
  viewerRole: DuelRole;
}

/**
 * The viewer's own copy of a sentence round in PvE and PvP duels. Remount it per
 * question (`key={duel.currentItemIndex}`) so per-round state resets.
 *
 * PvE offers the shared hint pool. PvP offers sabotages, and draws the
 * opponent's incoming sabotage on the board.
 */
export function SentenceBoard({ duel, sessionItem, question, viewerRole }: SentenceBoardProps) {
  const submit = useMutation(api.gameplay.answerSentenceRound);
  const tap = useMutation(api.gameplay.tapSentenceTile);
  const removeLast = useMutation(api.gameplay.removeLastSentenceTile);
  const clearBoard = useMutation(api.gameplay.clearSentenceBoard);
  const confirm = useMutation(api.gameplay.confirmSentenceRound);

  const duelId = duel._id;
  const questionIndex = duel.currentItemIndex;
  const round = { duelId, questionIndex };
  const roleView = forRole(duel, viewerRole);

  const progress = duel.sentenceProgress?.find(
    (entry) => entry.questionIndex === questionIndex && entry.role === viewerRole,
  );
  const placedTileIndices = progress?.placedTileIndices ?? [];
  const completed = progress?.completed ?? false;

  const secondsLeft = useSentenceTimer(duel);
  const locked = completed || secondsLeft === 0;

  // Movement effects last the whole question; sticky notes clear themselves.
  const { activeSabotage, sabotagePhase, clearSabotage } = useSabotageEffect({
    mySabotage: duel.duelMode === "pvp" ? roleView.mySabotage : undefined,
    phase: "answering",
    isLocked: locked,
  });

  const build = useSentenceBuild({
    placedTileIndices,
    locked,
    placeTile: (tileIndex) => tap({ ...round, tileIndex }),
    removeLastTile: () => removeLast(round),
    clearTiles: () => clearBoard(round),
    checkSentence: () => {
      // The opponent cannot sabotage the same question twice, so a retry is a clean board.
      clearSabotage();
      return confirm(round);
    },
  });

  // Submits once: when a correct check completes the sentence, or when time runs out.
  const submittedRef = useRef(false);
  useEffect(() => {
    if (!locked || submittedRef.current) return;
    submittedRef.current = true;
    submit({ duelId, questionIndex, timedOut: !completed }).catch((error) => {
      submittedRef.current = false;
      reportDuelError("Could not submit sentence")(error);
    });
  }, [locked, completed, submit, duelId, questionIndex]);

  return (
    <SentenceBuildBoard
      roundLabel={`Round ${questionIndex + 1} of ${duel.sessionItems.length}`}
      themeName={sessionItem.themeName}
      englishPrompt={question.englishPrompt}
      tilePool={question.tilePool}
      tileMeanings={question.tileMeanings}
      placedTileIndices={placedTileIndices}
      eliminatedTileIndices={duel.currentQuestionEliminatedTileIndices}
      revealedTiles={duel.currentQuestionRevealedTiles}
      activeSabotage={activeSabotage}
      sabotagePhase={sabotagePhase}
      secondsLeft={secondsLeft}
      locked={locked}
      showActions
      {...build}
      belowActions={
        <>
          <SentenceTools duel={duel} roleView={roleView} locked={locked} />
          <SentenceFeedback
            duel={duel}
            sessionItem={sessionItem}
            question={question}
            completed={completed}
          />
        </>
      }
    />
  );
}

function SentenceTools({
  duel,
  roleView,
  locked,
}: {
  duel: Doc<"duels">;
  roleView: DuelRoleView;
  locked: boolean;
}) {
  const fireHint = useMutation(api.hintPool.fireSentenceHint);
  const sendSabotage = useMutation(api.sabotage.sendSabotage);

  if (duel.duelMode === "pvp") {
    const sabotagesRemaining = MAX_SABOTAGES - roleView.mySabotagesUsed;
    return (
      <div className="mt-4">
        <SabotageSystemUI
          sabotagesRemaining={sabotagesRemaining}
          disabled={
            (locked && !roleView.myAnswered) ||
            roleView.theirAnswered ||
            // Wiped on every advance, so it only exists for the question it was sent on.
            roleView.theirSabotage !== undefined
          }
          onSendSabotage={(effect) => {
            sendSabotage({ duelId: duel._id, effect }).catch(
              reportDuelError("Could not send sabotage"),
            );
          }}
          dataTestIdBase="sentence-sabotage"
        />
      </div>
    );
  }

  if (locked) return null;
  return (
    <div className="mt-4">
      <HintPoolUI
        buttons={SENTENCE_HINT_BUTTONS}
        usedHints={duel.sentenceHintPoolUsed}
        currentQuestionHintFired={duel.currentQuestionHintFired}
        onFireHint={(hintType) => {
          fireHint({ duelId: duel._id, hintType }).catch(reportDuelError("Failed to use hint"));
        }}
      />
    </div>
  );
}

function SentenceFeedback({
  duel,
  sessionItem,
  question,
  completed,
}: Pick<SentenceBoardProps, "duel" | "sessionItem" | "question"> & { completed: boolean }) {
  const colors = useAppearanceColors();
  const spanishSentence = question.answerRevealedToViewer ? question.spanishSentence : undefined;

  return (
    <>
      {spanishSentence && (
        <>
          <div
            className="mt-5 w-full max-w-md rounded-xl border-2 p-3 text-center text-sm font-semibold shadow"
            style={{
              borderColor: colors.status.success.dark,
              backgroundColor: colors.status.success.DEFAULT,
              color: "#fff",
            }}
            data-testid="sentence-feedback"
          >
            Correct: {spanishSentence}
          </div>
          <SentenceListenButton
            audioKey={`duel-sentence-${duel._id}-${duel.currentItemIndex}`}
            spanishSentence={spanishSentence}
            sessionItem={sessionItem}
            className="mt-3"
            dataTestId="sentence-listen"
          />
        </>
      )}

      {completed && (
        <div
          className="mt-3 rounded-lg px-4 py-2 text-sm font-semibold shadow"
          style={{
            backgroundColor: colors.status.success.DEFAULT,
            color: "#fff",
          }}
          data-testid="sentence-completed"
        >
          Sentence built — waiting for the round to advance.
        </div>
      )}
    </>
  );
}
