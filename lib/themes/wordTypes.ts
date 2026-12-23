import { getLanguageName, type LearningLanguage } from "../languages";
import { FRENCH_WORD_TYPE_GRAMMAR } from "./wordTypeGrammar/french";
import { GERMAN_WORD_TYPE_GRAMMAR } from "./wordTypeGrammar/german";
import { SPANISH_WORD_TYPE_GRAMMAR } from "./wordTypeGrammar/spanish";
import type { WordTypeGrammar, WordTypeGrammarRules } from "./wordTypeGrammar/types";

export const DEFAULT_WORD_TYPE = "nouns" as const;

/** What a word type means on the English side, whichever language answers it. */
export const WORD_TYPE_CONFIG = {
  nouns: {
    label: "Nouns",
    singularLabel: "noun",
    pluralLabel: "nouns",
    englishWordLabel: "English word",
    englishWordExample: "English word",
    themeSubject: "English vocabulary words",
    commonFocus: "practical, commonly used vocabulary",
  },
  verbs: {
    label: "Verbs",
    singularLabel: "verb",
    pluralLabel: "verbs",
    englishWordLabel: "English verb",
    englishWordExample: 'English verb (e.g., "speak", "eat", "go")',
    themeSubject: "English verbs",
    commonFocus: "practical, commonly used verbs",
  },
  adjectives: {
    label: "Adjectives",
    singularLabel: "adjective",
    pluralLabel: "adjectives",
    englishWordLabel: "English adjective",
    englishWordExample: 'English adjective (e.g., "red", "tired", "interesting", "happy")',
    themeSubject: "English adjectives",
    commonFocus: "practical, commonly used adjectives",
  },
  adverbs: {
    label: "Adverbs",
    singularLabel: "adverb",
    pluralLabel: "adverbs",
    englishWordLabel: "English adverb",
    englishWordExample: 'English adverb (e.g., "quickly", "well", "always", "here", "very")',
    themeSubject: "English adverbs",
    commonFocus: "practical, commonly used adverbs",
  },
} as const;

export type WordType = keyof typeof WORD_TYPE_CONFIG;

export type WordTypeConfig = (typeof WORD_TYPE_CONFIG)[WordType] &
  WordTypeGrammarRules & { languageName: string };

const WORD_TYPE_GRAMMARS: Record<LearningLanguage, WordTypeGrammar> = {
  es: SPANISH_WORD_TYPE_GRAMMAR,
  fr: FRENCH_WORD_TYPE_GRAMMAR,
  de: GERMAN_WORD_TYPE_GRAMMAR,
};

export const WORD_TYPE_VALUES = Object.keys(WORD_TYPE_CONFIG) as WordType[];

export const WORD_TYPE_OPTIONS = WORD_TYPE_VALUES.map((value) => ({
  value,
  label: WORD_TYPE_CONFIG[value].label,
}));

export function isWordType(value: unknown): value is WordType {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(WORD_TYPE_CONFIG, value);
}

export function getWordTypeConfig(
  wordType: WordType,
  language: LearningLanguage
): WordTypeConfig {
  return {
    ...WORD_TYPE_CONFIG[wordType],
    ...WORD_TYPE_GRAMMARS[language][wordType],
    languageName: getLanguageName(language),
  };
}

export function getWordTypeLabel(
  wordType: WordType,
  options?: { uppercase?: boolean }
): string {
  const label = WORD_TYPE_CONFIG[wordType].label;
  return options?.uppercase ? label.toUpperCase() : label;
}

/** The note some correct answers of this kind end with, and what it means. */
export function getAnswerMarkerLegend(
  wordType: WordType,
  language: LearningLanguage
): { marker: string; meaning: string } | null {
  if (wordType === "verbs") return { marker: "(Irr)", meaning: "Irregular verb" };
  if (wordType === "nouns" && language === "fr") {
    return { marker: "(m) / (f)", meaning: "Masculine / feminine, because l' hides it" };
  }
  return null;
}
