import type {
  ViewerSafeDuel,
  ViewerSafeDuelQuestion,
} from "@/convex/helpers/viewerSafeDuel";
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

/** The partner's side of a finished round in a mixed-language or own-words duel. */
export interface PartnerAnswer {
  name: string;
  language: LearningLanguage;
  text: string;
  /** Null when the round's result isn't known, such as after a page reload. */
  isCorrect: boolean | null;
  /** What the partner was asked. Only set in own-words duels, where it differs. */
  prompt?: string;
}

/** Whether each player answers their own words, so the boards have nothing in common. */
export function isOwnWordsView(duel: Partial<Pick<ViewerSafeDuel, "ownWordsRounds">>): boolean {
  return Boolean(duel.ownWordsRounds);
}

/**
 * The partner's answer at a position. Null while it is hidden, or when both
 * players got the same item in the same language.
 */
export function getPartnerAnswer(
  duel: Pick<ViewerSafeDuel, "partnerAnswers" | "partnerLanguage" | "itemOrder"> &
    Partial<Pick<ViewerSafeDuel, "ownWordsRounds">>,
  position: number,
  partnerName: string,
  isCorrect: boolean | null
): PartnerAnswer | null {
  const ownWordsRound = duel.ownWordsRounds?.[position];
  if (ownWordsRound) {
    const { prompt, answer, isCorrect: partnerWasRight } = ownWordsRound.partner;
    return {
      name: partnerName,
      language: duel.partnerLanguage,
      text: answer,
      isCorrect: partnerWasRight,
      prompt,
    };
  }
  const text = duel.partnerAnswers?.[duel.itemOrder[position]];
  if (!text) return null;
  return { name: partnerName, language: duel.partnerLanguage, text, isCorrect };
}

/**
 * What to show as the right answer of a word round, or null while it is hidden.
 * It names the word itself, also when "None of the above" was the right option.
 */
export function getRevealedAnswerText(
  question: ViewerSafeWordQuestion,
  answer: string
): string | null {
  return question.answerRevealedToViewer ? formatRevealedAnswer(answer) : null;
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
