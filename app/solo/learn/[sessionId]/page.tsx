"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect } from "react";
import { DEFAULT_SOLO_STUDY_DURATION, SOLO_TIMER_OPTIONS } from "@/lib/soloLearnTimer";
import { encodeConfidenceParam } from "@/lib/soloConfidenceParam";
import { buildSoloSearchParams } from "@/lib/soloNavigation";
import type { SessionItem } from "@/lib/sessionItems";
import { useSoloSessionSource } from "@/app/solo/hooks/useSoloSessionSource";
import { SoloStatusScreen } from "@/app/solo/components/SoloStatusScreen";
import { useTTS } from "@/hooks/useTTS";
import { useSoloLearnState } from "./hooks/useSoloLearnState";
import { useSoloLearnTimer } from "./hooks/useSoloLearnTimer";
import { SoloLearnContent } from "./components/SoloLearnContent";

const TTS_KEY_PREFIX = "solo-learn-";

/** The study step before solo practice: look through the items, rate confidence, then practice. */
export default function LearnPhasePage() {
  const router = useRouter();
  const { sessionId } = useParams<{ sessionId: string }>();
  const {
    status,
    statusMessage,
    sessionItems,
    themeSummary,
    requestedThemeIds,
    soloPracticeSessionId,
    weeklyGoalId,
    returnTo,
    returnLabel,
    isSessionReady,
    durationParam,
  } = useSoloSessionSource({ loadingMessage: "Loading study session..." });

  const themeIdsKey = requestedThemeIds.join(",");
  const sessionSourceKey = soloPracticeSessionId
    ? `solo-practice:${soloPracticeSessionId}`
    : weeklyGoalId
      ? `weeklyGoal:${weeklyGoalId}:${themeIdsKey}`
      : themeIdsKey || "no-theme";
  const study = useSoloLearnState({ sessionItems, sessionSourceKey, sessionId });
  const { confidenceByItem, getItemKey } = study;

  const timer = useSoloLearnTimer(
    SOLO_TIMER_OPTIONS.find((option) => String(option) === durationParam) ??
      DEFAULT_SOLO_STUDY_DURATION,
    isSessionReady
  );

  const { playingWordKey, playTTS } = useTTS();
  const playItem = useCallback(
    (index: number, item: SessionItem) => {
      const text = item.kind === "word" ? item.answer : item.spanishSentence;
      void playTTS(`${TTS_KEY_PREFIX}${index}`, text, {
        storageId: item.ttsStorageId,
        themeId: item.themeId,
      });
    },
    [playTTS]
  );

  const startPractice = useCallback(() => {
    const urlParams = buildSoloSearchParams({
      soloPracticeSessionId,
      weeklyGoalId,
      themeIds: requestedThemeIds,
      returnTo,
      returnLabel,
    });
    urlParams.set(
      "confidence",
      encodeConfidenceParam(
        Object.fromEntries(
          sessionItems.map((_, index) => [index, confidenceByItem[getItemKey(index)] ?? 0])
        )
      )
    );
    router.push(`/solo/${sessionId}?${urlParams.toString()}`);
  }, [
    confidenceByItem,
    getItemKey,
    requestedThemeIds,
    returnLabel,
    returnTo,
    router,
    sessionId,
    sessionItems,
    soloPracticeSessionId,
    weeklyGoalId,
  ]);

  const isTimeUp = timer.timeRemaining === 0 && isSessionReady;
  useEffect(() => {
    if (isTimeUp) startPractice();
  }, [isTimeUp, startPractice]);

  const handleExit = () => router.push(returnTo);

  if (status !== "ready") {
    return (
      <SoloStatusScreen
        status={status}
        message={statusMessage}
        returnLabel={returnLabel}
        onExit={handleExit}
        testIdBase="solo-learn"
      />
    );
  }

  return (
    <SoloLearnContent
      sessionItems={sessionItems}
      themeSummary={themeSummary}
      study={study}
      timer={timer}
      playingItemIndex={
        playingWordKey === null ? null : Number(playingWordKey.slice(TTS_KEY_PREFIX.length))
      }
      playItem={playItem}
      onSkip={startPractice}
      onExit={handleExit}
    />
  );
}
