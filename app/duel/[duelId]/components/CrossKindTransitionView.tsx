"use client";

import type { Doc } from "@/convex/_generated/dataModel";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { CountdownControls } from "@/app/game/components/duel/CountdownControls";
import { forRole, type DuelRole } from "@/lib/duelRole";
import type {
  ViewerSafeDuelQuestion,
  ViewerSafeSentenceSessionItem,
} from "../hooks/duelSessionTypes";
import { deriveScoreNames, type DuelPlayerSummary } from "../hooks/duelViewModelHelpers";
import type { CrossKindRoundTransition } from "../hooks/useCrossKindRoundTransition";
import { useDuelCountdownActions } from "../hooks/useDuelCountdownActions";
import { DuelShell } from "./DuelShell";
import { SentenceListenButton } from "./SentenceListenButton";

interface CrossKindTransitionViewProps extends CrossKindRoundTransition {
  duel: Doc<"duels">;
  challenger: DuelPlayerSummary | null;
  opponent: DuelPlayerSummary | null;
  viewerRole: DuelRole;
}

/**
 * Reveal of the round that just ended, shown when `DuelSession` is about to swap
 * views (word to sentence, sentence to anything) or finish on a sentence. Past
 * questions always carry their answer, so everything here comes from the duel.
 */
export function CrossKindTransitionView({
  duel,
  challenger,
  opponent,
  viewerRole,
  transition,
  ...countdown
}: CrossKindTransitionViewProps) {
  const colors = useAppearanceColors();
  const { myScore, theirScore } = forRole(duel, viewerRole);
  const { myName, theirName } = deriveScoreNames(viewerRole, challenger, opponent);
  const { prevIndex } = transition;
  const { prompt, correctAnswer, sentenceItem } = priorRoundReveal(duel, prevIndex);

  return (
    <DuelShell
      myName={myName}
      theirName={theirName}
      myScore={myScore}
      theirScore={theirScore}
      livesRemaining={duel.livesRemaining}
      dataTestId="cross-kind-transition"
    >
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-4 overflow-y-auto">
        <div
          className="text-center text-xs uppercase tracking-widest"
          style={{ color: colors.text.muted }}
          data-testid="cross-kind-transition-round"
        >
          Round {prevIndex + 1} of {duel.sessionItems.length}
        </div>

        {/* Prompt and answer share one type scale, so the learner can line the
            two languages up word for word. */}
        <div className="mt-6 w-full flex flex-col items-center gap-3 text-center">
          <h1
            className="text-2xl sm:text-3xl font-bold leading-snug"
            style={{ color: colors.text.DEFAULT }}
            data-testid="cross-kind-transition-prompt"
          >
            {prompt}
          </h1>
          <div
            className="h-px w-16"
            style={{ backgroundColor: `${colors.text.muted}55` }}
            aria-hidden
          />
          <p
            className="text-2xl sm:text-3xl font-bold leading-snug"
            style={{ color: colors.status.success.light }}
            data-testid="cross-kind-transition-answer"
          >
            {correctAnswer}
          </p>
          {sentenceItem && correctAnswer && (
            <SentenceListenButton
              audioKey={`cross-kind-sentence-${duel._id}-${prevIndex}`}
              spanishSentence={correctAnswer}
              sessionItem={sentenceItem}
              dataTestId="cross-kind-transition-listen"
            />
          )}
        </div>

        <div className="mt-6">
          <CrossKindCountdown duel={duel} viewerRole={viewerRole} {...countdown} />
        </div>
      </div>
    </DuelShell>
  );
}

function priorRoundReveal(
  duel: Doc<"duels">,
  prevIndex: number,
): { prompt: string; correctAnswer?: string; sentenceItem?: ViewerSafeSentenceSessionItem } {
  const question = duel.duelQuestions[prevIndex] as ViewerSafeDuelQuestion;
  const item = duel.sessionItems[duel.itemOrder[prevIndex]];
  if (question.kind === "sentence") {
    return {
      prompt: question.englishPrompt,
      correctAnswer: question.spanishSentence,
      sentenceItem: item?.kind === "sentence" ? item : undefined,
    };
  }
  return {
    prompt: item?.kind === "word" ? item.word : "",
    correctAnswer: question.correctOption,
  };
}

function CrossKindCountdown({
  duel,
  viewerRole,
  secondsLeft,
  localPaused,
  onLocalPause,
  onLocalUnpause,
  onLocalSkip,
}: Pick<CrossKindTransitionViewProps, "duel" | "viewerRole"> &
  Omit<CrossKindRoundTransition, "transition">) {
  const countdownActions = useDuelCountdownActions(duel);

  if (duel.status !== "completed") {
    return (
      <CountdownControls
        countdown={secondsLeft}
        countdownPausedBy={duel.countdownPausedBy}
        countdownUnpauseRequestedBy={duel.countdownUnpauseRequestedBy}
        countdownSkipRequestedBy={duel.countdownSkipRequestedBy}
        userRole={viewerRole}
        dataTestIdBase="cross-kind-transition"
        {...countdownActions}
      />
    );
  }

  // The duel is already decided, so these controls are per player: the local hold
  // is presented as the viewer's own pause, and nobody has to confirm anything.
  return (
    <CountdownControls
      countdown={secondsLeft}
      countdownPausedBy={localPaused ? viewerRole : undefined}
      userRole={viewerRole}
      countdownLabel="Results"
      onPause={onLocalPause}
      onRequestUnpause={onLocalUnpause}
      onConfirmUnpause={onLocalUnpause}
      onSkip={onLocalSkip}
      dataTestIdBase="cross-kind-transition-final"
    />
  );
}
