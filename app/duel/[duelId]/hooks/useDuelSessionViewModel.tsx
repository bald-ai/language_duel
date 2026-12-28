"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { Doc } from "@/convex/_generated/dataModel";
import type { ViewerSafeDuel } from "@/convex/helpers/viewerSafeDuel";
import { NONE_OF_ABOVE } from "@/lib/answerShuffle";
import { getLanguageName } from "@/lib/languages";
import { forRole } from "@/lib/duelRole";
import { LanguageComparison } from "@/app/game/components/duel/LanguageComparison";
import { OwnWordsResults } from "@/app/game/components/duel/OwnWordsResults";
import { PVP_HINT_ELIMINATION_PICKS } from "@/lib/hintPool/constants";
import { getScoreboardLanguages } from "@/app/game/components/duel/Scoreboard";
import { MAX_SABOTAGES } from "@/lib/sabotage/constants";
import type { DuelViewProps, FrozenData } from "../components/DuelView";
import {
  deriveHintFlags,
  deriveScoreNames,
  getOpponentPickOnMyBoard,
} from "./duelViewModelHelpers";
import {
  getRevealedAnswerText,
  isOwnWordsView,
  isWordQuestion,
  requireWordQuestion,
  requireWordSessionItem,
  type ViewerSafeWordQuestion,
  type ViewerSafeWordSessionItem,
} from "./duelSessionTypes";
import { useDuelActions } from "./useDuelActions";
import { useDuelPhaseState } from "./useDuelPhaseState";
import { useDuelQuestionTimer } from "./useDuelQuestionTimer";
import { useHintPool } from "./useHintPool";
import { useSabotageEffect } from "./useSabotageEffect";

export type DuelPlayerSummary = Pick<
  Doc<"users">,
  "_id" | "name" | "nickname" | "discriminator" | "imageUrl"
>;

/**
 * Placeholder used only when a completed duel's last position is a sentence —
 * the standard view owns the final-results card and ignores per-question fields
 * in that state, so this value is never rendered. Word-only narrowing during
 * active play still goes through `requireWordQuestion`.
 */
const COMPLETED_PLACEHOLDER_WORD_QUESTION: ViewerSafeWordQuestion = {
  kind: "word",
  options: [],
  correctOption: "",
  answerRevealedToViewer: true,
  difficulty: "medium",
  points: 0,
};

export interface DuelSessionViewModelArgs {
  duel: ViewerSafeDuel;
  challenger: DuelPlayerSummary | null;
  opponent: DuelPlayerSummary | null;
  viewerRole: "challenger" | "opponent";
}

/**
 * Assembles the full `DuelViewProps` for a duel. The caller (the page) owns the
 * sign-in / membership gating, so this hook always has a valid signed-in viewer
 * who is a participant. It resolves the "displayed question" (the live word, or
 * the frozen snapshot during the transition) exactly once and hands DuelView a
 * ready-to-render set of nested prop groups — no second prop shape, no cast.
 */
export function useDuelSessionViewModel({
  duel,
  challenger,
  opponent,
  viewerRole,
}: DuelSessionViewModelArgs): DuelViewProps {
  const router = useRouter();

  const items = duel.sessionItems;
  const itemOrder = duel.itemOrder;
  const { index, currentQuestion, currentSessionWord } = currentWordRound(duel);
  const roleView = forRole(duel, viewerRole);
  const {
    myScore,
    theirScore,
    myAnswered,
    theirAnswered,
    mySabotage,
    theirSabotage,
    mySabotagesUsed,
    theirLastAnswer,
    theirRole,
  } = roleView;

  const isChallenger = viewerRole === "challenger";
  const { myName, theirName } = deriveScoreNames(
    isChallenger,
    challenger,
    opponent,
  );
  const phaseState = useDuelPhaseState({
    duel,
    index,
    theirLastAnswer: theirLastAnswer ?? null,
    theirName,
  });
  const {
    phase,
    frozenData,
    countdown,
    duelDuration,
    isRevealing,
    typedText,
    revealComplete,
    selectedAnswer,
    isLocked,
    hasTimedOutRef,
    lockedAnswerRef,
    setSelectedAnswer,
    setIsLocked,
    getHasAnsweredForIndex,
  } = phaseState;

  const { activeSabotage, sabotagePhase } = useSabotageEffect({
    mySabotage,
    phase,
    isLocked,
  });

  const actions = useDuelActions({
    duel,
    setIsLocked,
    lockedAnswerRef,
  });
  const hintPool = useHintPool({
    duelId: duel._id,
    usedHints: duel.hintPoolUsed,
    currentQuestionHintFired: duel.currentQuestionHintFired,
  });

  const questionTimer = useDuelQuestionTimer({
    phase,
    duelStatus: duel.status,
    duelId: duel._id,
    questionStartTime: duel.questionStartTime,
    questionTimerPausedAt: duel.questionTimerPausedAt,
    currentItemIndex: duel.currentItemIndex,
    questionIndex: index,
    myAnswered,
    hasTimedOutRef,
    onTimeout: actions.submitTimeoutAnswer,
  });

  useEffect(() => {
    if (duel.status === "stopped") {
      router.push("/");
    }
  }, [duel.status, router]);

  const isRoundOver = !currentSessionWord;

  const isPve = duel.duelMode === "pve";
  const isOwnWords = isOwnWordsView(duel);

  const hasAnswered = getHasAnsweredForIndex(index, myAnswered);
  const eliminatedOptions = duel.eliminatedOptions || [];
  const displayed =
    frozenData ??
    liveWordPresentation({
      duel,
      currentQuestion,
      currentSessionWord,
      index,
      selectedAnswer,
      theirLastAnswer,
    });
  const displayedIndex = displayed.itemIndex;

  const sourceThemeName = sourceThemeNameForRound(
    items,
    itemOrder,
    displayedIndex,
  );

  const hasSentSabotageThisQuestion = hasSentSabotageForQuestion(
    duel.questionStartTime,
    theirSabotage,
  );

  const hints = deriveHintFlags({
    isPve,
    hasAnswered,
    opponentHasAnswered: theirAnswered,
    hintRequestedBy: duel.hintRequestedBy,
    hintAccepted: duel.hintAccepted,
    eliminatedOptions,
    myRole: viewerRole,
    theirRole,
    gameEliminates: isOwnWords,
  });
  // The helper is not shown which options the game removed, only that it did.
  const gaveOwnWordsHint = isOwnWords && hints.theyRequestedHint && hints.hintAccepted;
  const handleConfirmAnswer = () => {
    if (!selectedAnswer) return;
    void actions.submitAnswer(selectedAnswer, index);
  };

  const handleOptionClick = (
    ans: string,
    canEliminateThis: boolean,
    isEliminated: boolean,
  ) => {
    if (phase !== "answering") return;
    if (canEliminateThis) {
      void actions.eliminateOption(ans);
    } else if (!hasAnswered && !isLocked && !isEliminated) {
      setSelectedAnswer(ans, index);
    }
  };

  // Giving a hint in a mixed-language duel means looking at the partner's board.
  const showsPartnerOptions = !frozenData && duel.hintRequesterQuestion !== null;

  const handlePlayAudio = () => {
    const activeWord = items[itemOrder[displayedIndex]];
    actions.playWordAudio(activeWord);
  };

  return {
    status: duel.status,
    duelMode: duel.duelMode,
    phase,
    isRoundOver,
    round: {
      itemCount: items.length,
      index: displayedIndex,
      word: displayed.word,
      sourceThemeName,
      frozenData,
      difficulty: displayed.difficulty,
      duelDuration,
      hintReveal: duel.currentQuestionHintReveal,
    },
    timer: {
      questionTimer,
      questionTimerPausedAt: duel.questionTimerPausedAt,
    },
    countdown: {
      value: countdown,
      pausedBy: duel.countdownPausedBy,
      unpauseRequestedBy: duel.countdownUnpauseRequestedBy,
      skipRequestedBy: duel.countdownSkipRequestedBy || [],
      userRole: viewerRole,
    },
    answers: {
      shuffledAnswers: displayed.shuffledAnswers,
      selectedAnswer: displayed.selectedAnswer,
      correctAnswer: displayed.correctAnswer,
      hasNoneOption: displayed.hasNoneOption,
      eliminatedOptions,
      opponentLastAnswer: displayed.opponentAnswer,
      language: showsPartnerOptions ? duel.partnerLanguage : duel.viewerLanguage,
      boardCaption: showsPartnerOptions
        ? `${theirName}'s options in ${getLanguageName(duel.partnerLanguage)}`
        : null,
      isRevealing,
      typedText,
      revealComplete,
      hasAnswered,
      opponentHasAnswered: theirAnswered,
      isLocked,
    },
    hints: {
      ...hints,
      eliminatedOptionsCount: gaveOwnWordsHint
        ? PVP_HINT_ELIMINATION_PICKS
        : eliminatedOptions.length,
      pool: {
        usedHints: hintPool.usedHints,
        usedCount: hintPool.usedCount,
        totalCount: hintPool.totalCount,
        currentQuestionHintFired: hintPool.currentQuestionHintFired,
      },
    },
    sabotage: {
      activeSabotage,
      sabotagePhase,
      sabotagesRemaining: MAX_SABOTAGES - mySabotagesUsed,
      hasSentSabotageThisQuestion,
    },
    score: {
      myName,
      theirName,
      myScore,
      theirScore,
      bossType: duel.bossType,
      livesRemaining: duel.livesRemaining,
      livesTotal: duel.livesTotal,
      languages: getScoreboardLanguages(duel),
      comparison: isOwnWords ? (
        <OwnWordsResults duel={duel} theirName={theirName} />
      ) : (
        <LanguageComparison duel={duel} theirName={theirName} />
      ),
    },
    actions: {
      onPauseCountdown: actions.pauseCountdown,
      onRequestUnpause: actions.requestUnpauseForControls,
      onConfirmUnpause: actions.confirmUnpauseCountdown,
      onSkipCountdown: actions.skipCountdown,
      onPlayAudio: handlePlayAudio,
      onOptionClick: handleOptionClick,
      onConfirmAnswer: handleConfirmAnswer,
      onRequestHint: () => void actions.requestHint(),
      onAcceptHint: () => void actions.acceptHint(),
      onFireHint: (hintType) => void hintPool.fireHint(hintType),
      onSendSabotage: (effect) => void actions.sendSabotage(effect),
      onExit: () => void actions.stopDuelAndGoHome(),
      onBackToHome: actions.goHome,
    },
    audio: { isPlaying: actions.isPlayingAudio },
  };
}

/** Select the actual last round for final results; active play uses the server cursor. */
function currentWordRound(duel: ViewerSafeDuel) {
  const isCompleted = duel.status === "completed";
  const rawIndex = duel.currentItemIndex;
  const index =
    isCompleted && duel.sessionItems.length > 0
      ? duel.sessionItems.length - 1
      : rawIndex;
  return {
    index,
    currentQuestion: displayedWordQuestion(duel, index, isCompleted),
    currentSessionWord: displayedWordItem(duel, index, isCompleted),
  };
}

function displayedWordQuestion(
  duel: ViewerSafeDuel,
  index: number,
  isCompleted: boolean,
): ViewerSafeWordQuestion {
  const question = duel.duelQuestions[index];
  // A sentence-last completion uses this view only for its final-results card.
  return isCompleted && !isWordQuestion(question)
    ? COMPLETED_PLACEHOLDER_WORD_QUESTION
    : requireWordQuestion(question);
}

function displayedWordItem(
  duel: ViewerSafeDuel,
  index: number,
  isCompleted: boolean,
): ViewerSafeWordSessionItem | null {
  const item = duel.sessionItems[duel.itemOrder[index]];
  if (!item || (isCompleted && item.kind !== "word")) return null;
  return requireWordSessionItem(item);
}

/** Match the frozen snapshot shape so every displayed field comes from the same round. */
function liveWordPresentation({
  duel,
  currentQuestion,
  currentSessionWord,
  index,
  selectedAnswer,
  theirLastAnswer,
}: {
  duel: ViewerSafeDuel;
  currentQuestion: ViewerSafeWordQuestion;
  currentSessionWord: ViewerSafeWordSessionItem | null;
  index: number;
  selectedAnswer: string | null;
  theirLastAnswer: string | null | undefined;
}): FrozenData {
  // Giving a hint in a mixed-language duel swaps the board: the viewer has
  // answered, and now crosses out options the partner can see.
  const hintBoard = duel.hintRequesterQuestion;
  return {
    word: currentSessionWord?.word ?? "",
    ...(hintBoard
      ? {
          correctAnswer: hintBoard.correctOption,
          hasNoneOption: hintBoard.correctOption === NONE_OF_ABOVE,
        }
      : revealedWordAnswer(currentQuestion, currentSessionWord)),
    shuffledAnswers: hintBoard?.options ?? currentQuestion.options,
    selectedAnswer: hintBoard ? null : selectedAnswer,
    opponentAnswer: getOpponentPickOnMyBoard(duel, theirLastAnswer),
    partnerAnswer: null,
    itemIndex: index,
    difficulty: {
      level: currentQuestion.difficulty,
      points: currentQuestion.points,
    },
  };
}

function revealedWordAnswer(
  question: ViewerSafeWordQuestion,
  word: ViewerSafeWordSessionItem | null,
) {
  const revealed = question.answerRevealedToViewer === true;
  return {
    correctAnswer: word && getRevealedAnswerText(question, word.answer),
    hasNoneOption: revealed ? question.correctOption === NONE_OF_ABOVE : null,
  };
}

function hasSentSabotageForQuestion(
  questionStartTime: number | undefined,
  theirSabotage: ViewerSafeDuel["opponentSabotage"],
) {
  return (
    typeof questionStartTime === "number" &&
    typeof theirSabotage?.timestamp === "number" &&
    theirSabotage.timestamp >= questionStartTime
  );
}

function sourceThemeNameForRound(
  items: ViewerSafeDuel["sessionItems"],
  itemOrder: number[],
  displayedIndex: number,
) {
  const hasMultipleThemes =
    new Set(items.map((sessionItem) => String(sessionItem.themeId))).size > 1;
  if (!hasMultipleThemes) return null;
  const visibleItemIndex = itemOrder[displayedIndex];
  const visibleItem = items[visibleItemIndex];
  if (!visibleItem) throw new Error("Round is missing its session item");
  return visibleItem.themeName;
}
