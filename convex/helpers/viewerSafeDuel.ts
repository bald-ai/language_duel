/**
 * What one player may see of a duel. `getDuel` ships this and nothing else.
 *
 * Every field is listed on purpose. The stored duel holds the answer key for
 * both decks, so a new column must never reach the client by default. The
 * viewer gets their own deck in their own language, and the partner's side only
 * once a round is settled for both players.
 */

import type { Doc, Id } from "../_generated/dataModel";
import { getPlayerDeck, isMixedLanguageDuel, isOwnWordsDuel } from "../../lib/duel/decks";
import { requireRelayState } from "../../lib/duel/relayState";
import {
  relayAnswerer,
  relayRemainingPositions,
  relayServedQuestion,
} from "../../lib/duel/relayEngine";
import { getTbtBoardRole } from "../../lib/duel/tbtEngine";
import type { DuelQuestionSnapshot } from "../../lib/answerShuffle";
import {
  getSessionItemAnswer,
  getSessionItemPrompt,
  getUniqueThemeIds,
  type SessionItem,
} from "../../lib/sessionItems";
import { getOtherRole, hasPlayerAnswered, type PlayerRole } from "./auth";
import { findSentenceProgress } from "../rules/sentenceGameplayRules";
import { TIMEOUT_ANSWER } from "../constants";

type WordQuestion = Extract<DuelQuestionSnapshot, { kind: "word" }>;
type SentenceQuestion = Extract<DuelQuestionSnapshot, { kind: "sentence" }>;

/**
 * A question with its answer key hidden until the round is over for the viewer.
 * Word questions hide `correctOption`; sentence questions hide `targetSentence`.
 */
export type ViewerSafeDuelQuestion =
  | (WordQuestion & { answerRevealedToViewer: true })
  | (Omit<WordQuestion, "correctOption"> & {
      correctOption?: undefined;
      answerRevealedToViewer: false;
    })
  | (SentenceQuestion & { answerRevealedToViewer: true })
  | (Omit<SentenceQuestion, "targetSentence"> & {
      targetSentence?: undefined;
      answerRevealedToViewer: false;
    });

/**
 * The partner's options, shown to the player who is giving them a hint in a
 * mixed-language duel. The giver has already answered. When both learn the same
 * language the giver's own options are the same ones, so this is null.
 */
export interface HintRequesterQuestion {
  options: string[];
  correctOption: string;
}

function revealQuestion(question: DuelQuestionSnapshot): ViewerSafeDuelQuestion {
  return { ...question, answerRevealedToViewer: true };
}

function hideQuestionAnswer(question: DuelQuestionSnapshot): ViewerSafeDuelQuestion {
  if (question.kind === "sentence") {
    const { targetSentence: _targetSentence, ...safe } = question;
    return { ...safe, answerRevealedToViewer: false };
  }
  const { correctOption: _correctOption, ...safe } = question;
  return { ...safe, answerRevealedToViewer: false };
}

/**
 * Blank everything on a session item that gives the answer away. Word items also
 * lose `wrongAnswers`: the option missing from that list is the right one.
 * Curated free-word hints still ride on the question's `tileMeanings`.
 */
function hideSessionItemAnswer(item: SessionItem): SessionItem {
  if (item.kind === "sentence") {
    return {
      ...item,
      targetSentence: "",
      wordMeanings: [],
      freeWordPositions: [],
      distractors: [],
      ttsStorageId: undefined,
    };
  }
  return { ...item, answer: "", wrongAnswers: [], ttsStorageId: undefined };
}

function isDuelOver(duel: Doc<"duels">): boolean {
  return duel.status === "completed" || duel.status === "stopped";
}

/** Whether a position is settled for one player, so its answer may be shown to them. */
function isPositionSettledFor(
  duel: Doc<"duels">,
  position: number,
  isCurrentSettled: boolean,
): boolean {
  if (isDuelOver(duel)) return true;
  if (duel.duelMode === "relay") {
    return duel.relayPhase === "feedback" && position === duel.relayAssignedIndex;
  }
  if (position < duel.currentItemIndex) return true;
  return position === duel.currentItemIndex && isCurrentSettled;
}

/** Map session item index → its position in the played order. */
function getPositionsByItemIndex(duel: Doc<"duels">): Map<number, number> {
  return new Map(duel.itemOrder.map((itemIndex, position) => [itemIndex, position]));
}

function requirePosition(positions: Map<number, number>, itemIndex: number, duel: Doc<"duels">) {
  const position = positions.get(itemIndex);
  if (position === undefined) {
    throw new Error(`duel ${duel._id} sessionItem index ${itemIndex} missing from itemOrder`);
  }
  return position;
}

function buildSessionItemsForViewer(duel: Doc<"duels">, viewerRole: PlayerRole): SessionItem[] {
  const positions = getPositionsByItemIndex(duel);
  const viewerAnswered = hasPlayerAnswered(duel, viewerRole);
  return getPlayerDeck(duel, viewerRole).sessionItems.map((item, itemIndex) =>
    isPositionSettledFor(duel, requirePosition(positions, itemIndex, duel), viewerAnswered)
      ? item
      : hideSessionItemAnswer(item)
  );
}

function buildQuestionsForViewer(
  duel: Doc<"duels">,
  viewerRole: PlayerRole,
): ViewerSafeDuelQuestion[] {
  // Relay serves one question at a time through `relayServedQuestion`.
  if (duel.duelMode === "relay") return [];
  const viewerAnswered = hasPlayerAnswered(duel, viewerRole);
  return getPlayerDeck(duel, viewerRole).duelQuestions.map((question, position) =>
    isPositionSettledFor(duel, position, viewerAnswered)
      ? revealQuestion(question)
      : hideQuestionAnswer(question)
  );
}

/**
 * How the partner's language says each item, by session item index. An entry
 * stays null until the round is over for both players. Null when both players
 * learn the same language, because there is nothing to compare, and in own-words
 * duels, where the partner had another item (see `buildOwnWordsRounds`).
 */
function buildPartnerAnswers(
  duel: Doc<"duels">,
  viewerRole: PlayerRole,
): Array<string | null> | null {
  if (!isMixedLanguageDuel(duel) || isOwnWordsDuel(duel)) return null;
  const positions = getPositionsByItemIndex(duel);
  const bothAnswered = duel.challengerAnswered && duel.opponentAnswered;
  return getPlayerDeck(duel, getOtherRole(viewerRole)).sessionItems.map((item, itemIndex) =>
    isPositionSettledFor(duel, requirePosition(positions, itemIndex, duel), bothAnswered)
      ? getSessionItemAnswer(item)
      : null
  );
}

/** One player's half of a finished own-words round. */
export interface OwnWordsRoundSide {
  /** The English word or sentence they were asked. */
  prompt: string;
  answer: string;
  /** The option they chose. Null on a timeout and on sentence rounds. */
  pickedOption: string | null;
  isCorrect: boolean;
}

export interface OwnWordsRound {
  viewer: OwnWordsRoundSide;
  partner: OwnWordsRoundSide;
}

/**
 * What both players were asked and how they did, for every finished round of an
 * own-words duel. Rounds are only recorded once both players have answered, so
 * the partner's open question never gets in here. Null for other duels.
 */
function buildOwnWordsRounds(
  duel: Doc<"duels">,
  viewerRole: PlayerRole,
): OwnWordsRound[] | null {
  if (!isOwnWordsDuel(duel)) return null;
  const partnerRole = getOtherRole(viewerRole);
  return (duel.playedRounds ?? []).map((round, position) => {
    const buildSide = (role: PlayerRole): OwnWordsRoundSide => {
      const item = getPlayerDeck(duel, role).sessionItems[duel.itemOrder[position]];
      return {
        prompt: getSessionItemPrompt(item),
        answer: getSessionItemAnswer(item),
        pickedOption: round[role].pickedOption ?? null,
        isCorrect: round[role].isCorrect,
      };
    };
    return { viewer: buildSide(viewerRole), partner: buildSide(partnerRole) };
  });
}

/** The partner's pick stays hidden while the viewer still has to answer. */
function buildLastAnswers(duel: Doc<"duels">, viewerRole: PlayerRole) {
  const partnerRole = getOtherRole(viewerRole);
  const hidesPartnerAnswer =
    !isDuelOver(duel) &&
    hasPlayerAnswered(duel, partnerRole) &&
    !hasPlayerAnswered(duel, viewerRole);
  const visible = (role: PlayerRole) =>
    role === partnerRole && hidesPartnerAnswer ? undefined : duel[`${role}LastAnswer`];

  return {
    challengerLastAnswer: visible("challenger"),
    opponentLastAnswer: visible("opponent"),
    partnerLastAnswerCorrect: hidesPartnerAnswer
      ? null
      : wasLastAnswerCorrect(duel, partnerRole),
  };
}

/**
 * Whether a player's stored last answer was right. The answer belongs to the
 * current round once they have answered it, and to the previous one before that.
 */
function wasLastAnswerCorrect(duel: Doc<"duels">, role: PlayerRole): boolean | null {
  const lastAnswer = duel[`${role}LastAnswer`];
  if (lastAnswer === undefined || duel.duelMode === "relay") return null;
  const position =
    isDuelOver(duel) || hasPlayerAnswered(duel, role)
      ? duel.currentItemIndex
      : duel.currentItemIndex - 1;
  const question = getPlayerDeck(duel, role).duelQuestions[position];
  if (!question) return null;
  return question.kind === "word"
    ? lastAnswer === question.correctOption
    : lastAnswer !== TIMEOUT_ANSWER;
}

/**
 * The two players solve their own boards, so nobody receives the partner's
 * placed tiles. Relay and a shared Tag Team board are played together and keep
 * every row.
 */
function buildSentenceProgressForViewer(duel: Doc<"duels">, viewerRole: PlayerRole) {
  const rows = duel.sentenceProgress ?? [];
  if (duel.duelMode === "relay") return rows;
  if (duel.duelMode === "tbt" && !isMixedLanguageDuel(duel)) return rows;
  return rows.filter((row) => row.role === viewerRole);
}

/** The partner's half of a mixed-language Tag Team sentence so far. */
export interface TbtPartnerBoard {
  /** Tiles the partner has placed, in their own language. All are correct. */
  placedWords: string[];
  isFinished: boolean;
}

function buildTbtView(duel: Doc<"duels">, viewerRole: PlayerRole) {
  const isMixed = isMixedLanguageDuel(duel);
  const boardRole = getTbtBoardRole(viewerRole, isMixed);
  return {
    tbtTurn: duel.tbtTurn,
    tbtLastWrongTileIndex: duel.tbtLastWrongTiles?.[boardRole],
    tbtPartnerBoard:
      duel.duelMode === "tbt" && isMixed
        ? buildTbtPartnerBoard(duel, getOtherRole(viewerRole))
        : null,
  };
}

function buildTbtPartnerBoard(
  duel: Doc<"duels">,
  partnerRole: PlayerRole
): TbtPartnerBoard {
  const question = getPlayerDeck(duel, partnerRole).duelQuestions[duel.currentItemIndex];
  if (!question || question.kind !== "sentence") {
    throw new Error(`Tag Team duel ${duel._id} has no sentence at ${duel.currentItemIndex}`);
  }
  const board = findSentenceProgress(duel, duel.currentItemIndex, partnerRole);
  return {
    placedWords: (board?.placedTileIndices ?? []).map((index) => question.tilePool[index]),
    isFinished: board?.completed === true,
  };
}

function isHintProvider(duel: Doc<"duels">, viewerRole: PlayerRole): boolean {
  return (
    duel.status === "active" &&
    duel.hintAccepted === true &&
    duel.hintRequestedBy === getOtherRole(viewerRole) &&
    hasPlayerAnswered(duel, viewerRole)
  );
}

/**
 * Hint effects belong to one deck. A player sees the effects on their own
 * options, and the player giving a hint sees them on the requester's options.
 * An own-words duel removes options by itself, so its hint giver sees neither.
 */
function buildHintView(duel: Doc<"duels">, viewerRole: PlayerRole) {
  const isOwnWords = isOwnWordsDuel(duel);
  const givesHint = !isOwnWords && isHintProvider(duel, viewerRole);
  const boardRole = givesHint ? getOtherRole(viewerRole) : viewerRole;
  const effects =
    isOwnWords && duel.hintRequestedBy !== viewerRole
      ? undefined
      : duel.currentQuestionHintEffects?.[duel.languages[boardRole]];
  return {
    hintRequestedBy: duel.hintRequestedBy,
    hintAccepted: duel.hintAccepted,
    hintPoolUsed: duel.hintPoolUsed,
    sentenceHintPoolUsed: duel.sentenceHintPoolUsed,
    currentQuestionHintFired: duel.currentQuestionHintFired,
    currentQuestionTimerBonusSeconds: duel.currentQuestionTimerBonusSeconds,
    hintRequesterQuestion:
      givesHint && isMixedLanguageDuel(duel)
        ? getHintRequesterQuestion(duel, boardRole)
        : null,
    eliminatedOptions: effects?.eliminatedOptions,
    currentQuestionHintReveal: effects?.reveal,
    currentQuestionEliminatedTileIndices: effects?.eliminatedTileIndices,
    currentQuestionRevealedTiles: effects?.revealedTiles,
  };
}

function getHintRequesterQuestion(
  duel: Doc<"duels">,
  requesterRole: PlayerRole,
): HintRequesterQuestion | null {
  const question = getPlayerDeck(duel, requesterRole).duelQuestions[duel.currentItemIndex];
  if (!question || question.kind !== "word") return null;
  return { options: question.options, correctOption: question.correctOption };
}

type RelayView = Pick<
  Doc<"duels">,
  | "relayPicker"
  | "relayPhase"
  | "relayAssignedIndex"
  | "relayResolvedIndices"
  | "relayHardUpgradeIndices"
  | "relayHardBudget"
  | "relayAnswerStartedAt"
  | "relayLastResult"
> & {
  /** In the answerer's language. */
  relayServedQuestion: ViewerSafeDuelQuestion | null;
  /** Recording of the served answer, once it is revealed. */
  relayServedTtsStorageId: Id<"_storage"> | null;
  relayRemainingPositions: number[];
};

/**
 * Relay shows both players the same served question, in the answerer's language.
 * It is revealed in the feedback phase and masked while the answerer is on it,
 * so the watching picker does not see the key either.
 */
function buildRelayView(source: Doc<"duels">): RelayView {
  if (source.duelMode !== "relay") {
    return {
      relayServedQuestion: null,
      relayServedTtsStorageId: null,
      relayRemainingPositions: [],
    };
  }
  const duel = requireRelayState(source);
  const served = duel.relayPhase === "pick" ? undefined : relayServedQuestion(duel);
  const isRevealed = duel.relayPhase === "feedback" || duel.status !== "active";
  const answererItems = getPlayerDeck(duel, relayAnswerer(duel)).sessionItems;
  const servedItem =
    served && duel.relayAssignedIndex !== undefined
      ? answererItems[duel.itemOrder[duel.relayAssignedIndex]]
      : undefined;
  return {
    relayPicker: duel.relayPicker,
    relayPhase: duel.relayPhase,
    relayAssignedIndex: duel.relayAssignedIndex,
    relayResolvedIndices: duel.relayResolvedIndices,
    relayHardUpgradeIndices: duel.relayHardUpgradeIndices,
    relayHardBudget: duel.relayHardBudget,
    relayAnswerStartedAt: duel.relayAnswerStartedAt,
    relayLastResult: duel.relayLastResult,
    relayServedQuestion: served
      ? isRevealed
        ? revealQuestion(served)
        : hideQuestionAnswer(served)
      : null,
    relayServedTtsStorageId: (isRevealed && servedItem?.ttsStorageId) || null,
    relayRemainingPositions: relayRemainingPositions(duel),
  };
}

export function buildViewerSafeDuel(duel: Doc<"duels">, viewerRole: PlayerRole) {
  return {
    _id: duel._id,
    challengerId: duel.challengerId,
    opponentId: duel.opponentId,
    themeIds: isOwnWordsDuel(duel)
      ? getUniqueThemeIds(getPlayerDeck(duel, viewerRole).sessionItems)
      : duel.themeIds,
    sourceType: duel.sourceType,
    weeklyGoalId: duel.weeklyGoalId,
    bossType: duel.bossType,
    spacedRepetitionStep: duel.spacedRepetitionStep,
    livesTotal: duel.livesTotal,
    livesRemaining: duel.livesRemaining,
    status: duel.status,
    createdAt: duel.createdAt,
    duelMode: duel.duelMode,
    duelDifficultyPreset: duel.duelDifficultyPreset,
    viewerLanguage: duel.languages[viewerRole],
    partnerLanguage: duel.languages[getOtherRole(viewerRole)],

    currentItemIndex: duel.currentItemIndex,
    itemOrder: duel.itemOrder,
    challengerAnswered: duel.challengerAnswered,
    opponentAnswered: duel.opponentAnswered,
    challengerScore: duel.challengerScore,
    opponentScore: duel.opponentScore,

    questionStartTime: duel.questionStartTime,
    questionTimerPausedAt: duel.questionTimerPausedAt,
    questionTimerPausedBy: duel.questionTimerPausedBy,
    countdownPausedBy: duel.countdownPausedBy,
    countdownPausedAt: duel.countdownPausedAt,
    countdownUnpauseRequestedBy: duel.countdownUnpauseRequestedBy,
    countdownSkipRequestedBy: duel.countdownSkipRequestedBy,

    challengerSabotage: duel.challengerSabotage,
    opponentSabotage: duel.opponentSabotage,
    challengerSabotagesUsed: duel.challengerSabotagesUsed,
    opponentSabotagesUsed: duel.opponentSabotagesUsed,

    sessionItems: buildSessionItemsForViewer(duel, viewerRole),
    duelQuestions: buildQuestionsForViewer(duel, viewerRole),
    partnerAnswers: buildPartnerAnswers(duel, viewerRole),
    ownWordsRounds: buildOwnWordsRounds(duel, viewerRole),
    sentenceProgress: buildSentenceProgressForViewer(duel, viewerRole),
    ...buildLastAnswers(duel, viewerRole),
    ...buildHintView(duel, viewerRole),
    ...buildRelayView(duel),
    ...buildTbtView(duel, viewerRole),
  };
}

/** A duel as one player sees it: the shape every duel screen renders from. */
export type ViewerSafeDuel = ReturnType<typeof buildViewerSafeDuel>;
