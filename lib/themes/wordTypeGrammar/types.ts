import type { WordType } from "../wordTypes";

/** How one word type is written, checked and mis-written in one language. */
export interface WordTypeGrammarRules {
  themeTaskTranslation: string;
  answerLabel: string;
  answerExample: string;
  wrongAnswerLabel: string;
  wrongAnswerShortLabel: string;
  wrongAnswerExampleLabel: string;
  /** The note the correct answer may end with, or null when it never has one. */
  correctAnswerMarkerNote: string | null;
  formatRules: readonly string[];
  wrongAnswerStrategyRules: readonly string[];
  regenerateWrongStrategyRules: readonly string[];
}

export type WordTypeGrammar = Record<WordType, WordTypeGrammarRules>;
