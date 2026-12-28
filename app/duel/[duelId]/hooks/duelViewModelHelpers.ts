import type { ViewerSafeDuel } from "@/convex/helpers/viewerSafeDuel";
import { NONE_OF_ABOVE } from "@/lib/answerShuffle";
import { formatVisibleUser } from "@/lib/userDisplay";
import { PVP_HINT_ELIMINATION_PICKS } from "@/lib/hintPool/constants";
import {
  getPartnerAnswer,
  getRevealedAnswerText,
  isOwnWordsView,
  requireWordQuestion,
  requireWordSessionItem,
} from "./duelSessionTypes";
import type { DuelPlayerSummary } from "./useDuelSessionViewModel";
import type { FrozenData } from "../components/DuelView";

type DuelRole = "challenger" | "opponent";

export type DuelHintFlags = {
  canRequestHint: boolean;
  iRequestedHint: boolean;
  theyRequestedHint: boolean;
  hintAccepted: boolean;
  canAcceptHint: boolean;
  isHintProvider: boolean;
  canEliminate: boolean;
};

/**
 * The seven cooperative-hint flags for the viewer. This is the single source of
 * truth for hint policy: PvE has no cooperative hints, so it short-circuits to
 * all-false here rather than having a downstream layer discard the result.
 */
export function deriveHintFlags(args: {
  isPve: boolean;
  hasAnswered: boolean;
  opponentHasAnswered: boolean;
  hintRequestedBy: string | undefined;
  hintAccepted: boolean | undefined;
  eliminatedOptions: string[];
  myRole: DuelRole;
  theirRole: DuelRole;
  /** In own-words duels the game removes the options, so the helper picks none. */
  gameEliminates?: boolean;
}): DuelHintFlags {
  if (args.isPve) {
    return {
      canRequestHint: false,
      iRequestedHint: false,
      theyRequestedHint: false,
      hintAccepted: false,
      canAcceptHint: false,
      isHintProvider: false,
      canEliminate: false,
    };
  }

  const iRequestedHint = args.hintRequestedBy === args.myRole;
  const theyRequestedHint = args.hintRequestedBy === args.theirRole;
  const canOfferHint = args.hasAnswered && theyRequestedHint;
  const canAcceptHint = canOfferHint && !args.hintAccepted;
  const isHintProvider = canOfferHint && !!args.hintAccepted && !args.gameEliminates;
  const canEliminate =
    isHintProvider && args.eliminatedOptions.length < PVP_HINT_ELIMINATION_PICKS;

  return {
    canRequestHint:
      !args.hasAnswered && args.opponentHasAnswered && !args.hintRequestedBy,
    iRequestedHint,
    theyRequestedHint,
    hintAccepted: !!args.hintAccepted,
    canAcceptHint,
    isHintProvider,
    canEliminate,
  };
}

/** Resolve the viewer's and opponent's display names for the scoreboard. */
export function deriveScoreNames(
  isChallenger: boolean,
  challenger: DuelPlayerSummary | null,
  opponent: DuelPlayerSummary | null
): { myName: string; theirName: string } {
  return {
    myName: formatVisibleUser(isChallenger ? challenger : opponent, "You"),
    theirName: formatVisibleUser(isChallenger ? opponent : challenger, "Opponent"),
  };
}

/**
 * The opponent's pick, to mark on the viewer's own options. With different
 * languages or their own words it came from other options, so there is nothing to
 * mark here and `partnerAnswer` tells the story instead.
 */
export function getOpponentPickOnMyBoard(
  duel: Pick<ViewerSafeDuel, "viewerLanguage" | "partnerLanguage"> &
    Partial<Pick<ViewerSafeDuel, "ownWordsRounds">>,
  theirLastAnswer: string | null | undefined
): string | null {
  if (isOwnWordsView(duel)) return null;
  return duel.viewerLanguage === duel.partnerLanguage ? (theirLastAnswer ?? null) : null;
}

/**
 * Reconstruct the "frozen" snapshot of the just-answered word question shown
 * during the reveal/transition phase. Pure on purpose: the phase machine
 * (`useDuelPhaseState`) owns *when* to freeze; this owns *what* the frozen card
 * contains. Word-only — `prevIndex` landing on a sentence position throws via
 * the narrowing helpers rather than silently rendering an empty grid.
 */
export function buildFrozenData(args: {
  duel: ViewerSafeDuel;
  prevIndex: number;
  lockedAnswer: string | null;
  theirLastAnswer: string | null | undefined;
  theirName: string;
}): FrozenData {
  const { duel, prevIndex, lockedAnswer, theirLastAnswer, theirName } = args;

  const prevActualIndex = duel.itemOrder[prevIndex];
  const rawPrev = duel.sessionItems[prevActualIndex];
  if (!rawPrev) throw new Error("Frozen round is missing its session item");
  const prevWord = requireWordSessionItem(rawPrev);
  const prevQuestion = requireWordQuestion(duel.duelQuestions[prevIndex]);
  const prevCorrectOption = prevQuestion.correctOption ?? null;

  return {
    word: prevWord.word,
    correctAnswer: getRevealedAnswerText(prevQuestion, prevWord.answer),
    shuffledAnswers: prevQuestion.options,
    selectedAnswer: lockedAnswer,
    opponentAnswer: getOpponentPickOnMyBoard(duel, theirLastAnswer),
    partnerAnswer: getPartnerAnswer(
      duel,
      prevIndex,
      theirName,
      duel.partnerLastAnswerCorrect
    ),
    itemIndex: prevIndex,
    hasNoneOption:
      prevCorrectOption === null ? null : prevCorrectOption === NONE_OF_ABOVE,
    difficulty: {
      level: prevQuestion.difficulty,
      points: prevQuestion.points,
    },
  };
}
