import type {
  ViewerSafeDuel,
  ViewerSafeDuelQuestion,
} from "@/convex/helpers/viewerSafeDuel";
import { NONE_OF_ABOVE } from "@/lib/answerShuffle";
import type { LearningLanguage } from "@/lib/languages";
import { formatRevealedAnswer } from "@/lib/stringUtils";

type RawSessionItem = ViewerSafeDuel["sessionItems"][number];

/**
 * A duel question as `getDuel` ships it, with the answer key filled in once the
 * viewer has answered. Mixed-content duels serve a word or a sentence shape per
 * position. Use the narrowing helpers below to assert the expected kind at the
 * boundary — the word-only hooks crash loudly on a sentence position rather
 * than silently rendering an empty MC grid.
 */
export type { ViewerSafeDuelQuestion };

export type ViewerSafeWordQuestion = Extract<ViewerSafeDuelQuestion, { kind: "word" }>;
export type ViewerSafeSentenceQuestion = Extract<ViewerSafeDuelQuestion, { kind: "sentence" }>;

export type ViewerSafeWordSessionItem = Extract<RawSessionItem, { kind: "word" }>;
export type ViewerSafeSentenceSessionItem = Extract<RawSessionItem, { kind: "sentence" }>;

/** The partner's side of a finished round in a mixed-language duel. */
export interface PartnerAnswer {
  name: string;
  language: LearningLanguage;
  text: string;
  /** Null when the round's result isn't known, such as after a page reload. */
  isCorrect: boolean | null;
}

/**
 * The partner's answer at a position, or null while it is hidden or when both
 * players learn the same language.
 */
export function getPartnerAnswer(
  duel: Pick<ViewerSafeDuel, "partnerAnswers" | "partnerLanguage" | "itemOrder">,
  position: number,
  partnerName: string,
  isCorrect: boolean | null
): PartnerAnswer | null {
  const text = duel.partnerAnswers?.[duel.itemOrder[position]];
  if (!text) return null;
  return { name: partnerName, language: duel.partnerLanguage, text, isCorrect };
}

/**
 * What to show as the right answer of a word round, or null while it is hidden:
 * the winning option as the board spells it, or the word that was held back when
 * "None of the above" wins.
 */
export function getRevealedAnswerText(
  question: ViewerSafeWordQuestion,
  answer: string
): string | null {
  if (!question.answerRevealedToViewer) return null;
  return question.correctOption === NONE_OF_ABOVE
    ? formatRevealedAnswer(answer)
    : (question.correctOption ?? null);
}

/**
 * Narrow a polymorphic duel question to its word variant. Throws if the
 * caller landed on a sentence position by mistake — the word-only view-model
 * hooks (`useDuelSessionViewModel`, `useDuelPhaseState`) call this to keep
 * sentence content from silently rendering an empty MC grid.
 */
export function requireWordQuestion(question: ViewerSafeDuelQuestion): ViewerSafeWordQuestion {
  if (question.kind !== "word") {
    throw new Error("Expected a word duel question but got a sentence question");
  }
  return question;
}

export function requireWordSessionItem(item: RawSessionItem): ViewerSafeWordSessionItem {
  if (item.kind !== "word") {
    throw new Error("Expected a word session item but got a sentence item");
  }
  return item;
}

export function isWordQuestion(question: ViewerSafeDuelQuestion | undefined): question is ViewerSafeWordQuestion {
  return question?.kind === "word";
}

export function isSentenceQuestion(question: ViewerSafeDuelQuestion | undefined): question is ViewerSafeSentenceQuestion {
  return question?.kind === "sentence";
}
