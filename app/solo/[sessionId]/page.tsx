"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo } from "react";
import { formatDuration } from "@/lib/displayFormat";
import { decodeConfidenceParam } from "@/lib/soloConfidenceParam";
import type { SessionItem } from "@/lib/sessionItems";
import { useSoloSessionSource } from "@/app/solo/hooks/useSoloSessionSource";
import { SoloStatusScreen } from "@/app/solo/components/SoloStatusScreen";
import { SoloPageShell } from "@/app/solo/components/SoloPageShell";
import { SoloExitButton } from "@/app/solo/components/SoloExitButton";
import { SoloHeader } from "@/app/solo/components/SoloHeader";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { useTTS } from "@/hooks/useTTS";
import { useSoloSession } from "./hooks/useSoloSession";
import { useSoloCompletionReporting } from "./hooks/useSoloCompletionReporting";
import { CompletionScreen } from "./components/CompletionScreen";
import { SoloQuestion } from "./components/SoloQuestion";
import { SentenceClozeQuestion } from "./components/SentenceClozeQuestion";

/** Solo practice: loads the chosen items, runs the session, and saves its progress. */
export default function SoloPracticePage() {
  const router = useRouter();
  const {
    status,
    statusMessage,
    sessionItems,
    themeSummary,
    soloPracticeSessionId,
    returnTo,
    returnLabel,
    spacedRepetitionStep,
    isBossPractice,
    confidenceParam,
  } = useSoloSessionSource({ loadingMessage: "Loading practice..." });

  const initialConfidenceByItemIndex = useMemo(
    () => decodeConfidenceParam(confidenceParam),
    [confidenceParam]
  );
  const practice = useSoloSession({ items: sessionItems, initialConfidenceByItemIndex });
  const { session, currentItem } = practice;
  const { handleCorrectWithProgress } = useSoloCompletionReporting({
    soloPracticeSessionId,
    spacedRepetitionStep,
    isBossPractice,
    session,
    handleCorrect: practice.handleCorrect,
  });

  const handleExit = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    router.push(returnTo);
  }, [router, returnTo]);

  const statusScreenProps = { returnLabel, onExit: handleExit, testIdBase: "solo-practice" };

  if (status !== "ready") {
    return <SoloStatusScreen {...statusScreenProps} status={status} message={statusMessage} />;
  }

  if (sessionItems.length === 0) {
    return (
      <SoloStatusScreen
        {...statusScreenProps}
        status="invalid"
        message="This selection has no items to practice"
      />
    );
  }

  if (!session.initialized || !currentItem) {
    return (
      <SoloStatusScreen
        {...statusScreenProps}
        status="loading"
        message="Preparing your next question..."
      />
    );
  }

  return (
    <SoloPageShell>
      <div
        className={`relative z-10 flex-1 min-h-0 flex flex-col items-center w-full max-w-xl mx-auto px-6 pt-6 pb-0 ${
          session.completed ? "justify-center" : ""
        }`}
      >
        {session.completed ? (
          <CompletionScreen
            questionsAnswered={session.questionsAnswered}
            correctAnswers={session.correctAnswers}
            totalItems={sessionItems.length}
            totalDuration={practice.elapsedTime}
            onExit={handleExit}
            exitLabel={returnLabel}
          />
        ) : (
          <>
            <div
              className="w-full flex justify-end animate-slide-up delay-100"
              style={{
                paddingTop: "max(1rem, var(--sat))",
                paddingRight: "max(0px, var(--sar))",
              }}
            >
              <SoloExitButton onExit={handleExit} dataTestId="solo-practice-exit" />
            </div>
            <ActivePractice
              practice={practice}
              currentItem={currentItem}
              sessionItems={sessionItems}
              themeSummary={themeSummary}
              onCorrect={handleCorrectWithProgress}
            />
          </>
        )}
      </div>
    </SoloPageShell>
  );
}

function ActivePractice({
  practice,
  currentItem,
  sessionItems,
  themeSummary,
  onCorrect,
}: {
  practice: ReturnType<typeof useSoloSession>;
  currentItem: SessionItem;
  sessionItems: SessionItem[];
  themeSummary: string;
  onCorrect: () => void;
}) {
  const colors = useAppearanceColors();
  const { playingWordKey, playTTS } = useTTS();
  const { session, masteredCount } = practice;
  const itemCount = sessionItems.length;
  const hasMultipleThemes = new Set(sessionItems.map((item) => item.themeId)).size > 1;
  const sentenceTTSKey = `solo-practice-sentence-${session.currentItemIndex ?? 0}-${session.questionKey}`;

  return (
    <>
      <SoloHeader
        variant="outline"
        subtitle={
          <div
            className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full border-2 text-xs uppercase tracking-widest max-w-full"
            style={{
              backgroundColor: colors.background.elevated,
              borderColor: colors.primary.dark,
              color: colors.text.muted,
            }}
          >
            <span className="truncate max-w-[240px]">{themeSummary}</span>
          </div>
        }
      />

      <section
        className="w-full rounded-3xl border-2 p-4 sm:p-5 mb-4 backdrop-blur-sm animate-slide-up delay-200"
        style={{
          backgroundColor: colors.background.elevated,
          borderColor: colors.primary.dark,
          boxShadow: `0 18px 45px ${colors.primary.glow}`,
        }}
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-widest" style={{ color: colors.text.muted }}>
              Elapsed Time
            </div>
            <div className="mt-1 text-3xl sm:text-4xl font-mono" style={{ color: colors.text.DEFAULT }}>
              {formatDuration(practice.elapsedTime)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs uppercase tracking-widest" style={{ color: colors.text.muted }}>
              Mastered
            </div>
            <div className="mt-1 text-lg font-semibold" style={{ color: colors.text.DEFAULT }}>
              {masteredCount} / {itemCount}
            </div>
            <div className="text-xs" style={{ color: colors.text.muted }}>
              Pool {session.activePool.length} active
            </div>
          </div>
        </div>

        <div
          className="mt-4 h-2 rounded-full border-2"
          style={{ backgroundColor: colors.background.DEFAULT, borderColor: colors.primary.dark }}
        >
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${(masteredCount / itemCount) * 100}%`,
              backgroundImage: `linear-gradient(90deg, ${colors.primary.DEFAULT}, ${colors.cta.DEFAULT})`,
            }}
          />
        </div>
      </section>

      {currentItem.kind === "word" ? (
        <SoloQuestion
          session={session}
          currentWord={currentItem}
          hasMultipleThemes={hasMultipleThemes}
          feedback={practice.feedback}
          onCorrect={onCorrect}
          onIncorrect={practice.handleIncorrect}
          onLevel0GotIt={practice.handleLevel0GotIt}
          onLevel0NotYet={practice.handleLevel0NotYet}
        />
      ) : (
        <SentenceClozeQuestion
          key={session.questionKey}
          level={session.questionLevel}
          currentSentence={currentItem}
          hasMultipleThemes={hasMultipleThemes}
          onCorrect={onCorrect}
          onIncorrect={practice.handleIncorrect}
          isTTSPlaying={playingWordKey === sentenceTTSKey}
          isTTSDisabled={playingWordKey !== null}
          onPlayTTS={() =>
            void playTTS(sentenceTTSKey, currentItem.spanishSentence, {
              storageId: currentItem.ttsStorageId,
              themeId: currentItem.themeId,
            })
          }
        />
      )}

      <div
        className="mt-4 text-xs uppercase tracking-widest"
        style={{ color: colors.text.DEFAULT }}
      >
        Questions: {session.questionsAnswered} | Correct: {session.correctAnswers}
      </div>
    </>
  );
}
