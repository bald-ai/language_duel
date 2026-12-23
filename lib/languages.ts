/**
 * The languages a player can learn. Prompts are always English; each player
 * answers in their own learning language, so two players can share one duel
 * while learning different languages.
 */

export const LEARNING_LANGUAGES = ["es", "fr", "de"] as const;

export type LearningLanguage = (typeof LEARNING_LANGUAGES)[number];

/** Language used until a player picks one in Settings or on the home screen. */
export const DEFAULT_LEARNING_LANGUAGE: LearningLanguage = "es";

interface LearningLanguageConfig {
  /** English name, as shown in the UI and used in generation prompts. */
  name: string;
  /** The language's own name. */
  nativeName: string;
  /** Short badge text. */
  badge: string;
  /** Definite articles that open a noun answer, elided forms included. */
  definiteArticles: readonly string[];
  /** German writes every noun with a capital letter, wherever it stands. */
  capitalizesNouns: boolean;
  /** "I want a coffee", for input hints. */
  exampleSentence: string;
}

export const LEARNING_LANGUAGE_CONFIG: Record<LearningLanguage, LearningLanguageConfig> = {
  es: {
    name: "Spanish",
    nativeName: "Español",
    badge: "ES",
    definiteArticles: ["el", "la", "los", "las"],
    capitalizesNouns: false,
    exampleSentence: "Quiero un café.",
  },
  fr: {
    name: "French",
    nativeName: "Français",
    badge: "FR",
    definiteArticles: ["le", "la", "l'", "les"],
    capitalizesNouns: false,
    exampleSentence: "Je veux un café.",
  },
  de: {
    name: "German",
    nativeName: "Deutsch",
    badge: "DE",
    definiteArticles: ["der", "die", "das"],
    capitalizesNouns: true,
    exampleSentence: "Ich möchte einen Kaffee.",
  },
};

export function isLearningLanguage(value: unknown): value is LearningLanguage {
  return typeof value === "string" && (LEARNING_LANGUAGES as readonly string[]).includes(value);
}

export function getLanguageName(language: LearningLanguage): string {
  return LEARNING_LANGUAGE_CONFIG[language].name;
}

export function resolveLearningLanguage(
  user: { learningLanguage?: LearningLanguage } | null | undefined
): LearningLanguage {
  return user?.learningLanguage ?? DEFAULT_LEARNING_LANGUAGE;
}

/** "French", "French and German", "Spanish, French and German". */
export function formatLanguageNames(languages: readonly LearningLanguage[]): string {
  const names = languages.map(getLanguageName);
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
