import {
  THEME_ANSWER_INPUT_MAX_LENGTH,
  THEME_WRONG_ANSWER_INPUT_MAX_LENGTH,
} from "@/lib/themes/constants";
import {
  collectThemeIssues,
  formatThemeValidationIssue,
  type ThemeWordInput,
} from "@/lib/themes/serverValidation";
import { LEARNING_LANGUAGE_CONFIG, type LearningLanguage } from "@/lib/languages";
import {
  getAnswerMarker,
  normalizeApostrophes,
  normalizeEnglishPrompt,
  normalizeForComparison,
} from "@/lib/stringUtils";
import { type WordType } from "@/lib/themes/wordTypes";

type WordTypeRole = "answer" | "wrongAnswer";

const FRENCH_ELIDED_ARTICLE = "l'";

function hasCorrectAnswerMarker(value: string): boolean {
  return getAnswerMarker(value) !== null || value.includes("*");
}

/** Accents matter here: French "là" is an adverb, "la" is an article. */
function getDefiniteArticle(value: string, language: LearningLanguage): string | null {
  const comparable = normalizeApostrophes(value).trim().toLowerCase();
  return (
    LEARNING_LANGUAGE_CONFIG[language].definiteArticles.find((article) =>
      comparable.startsWith(article.endsWith("'") ? article : `${article} `)
    ) ?? null
  );
}

const INFINITIVE_RULES: Record<LearningLanguage, { endings: readonly string[]; description: string }> = {
  es: {
    endings: ["ar", "er", "ir", "arse", "erse", "irse"],
    description: "a Spanish infinitive ending in -ar, -er, or -ir, with -se if it is reflexive",
  },
  fr: { endings: ["er", "ir", "re"], description: "a French infinitive ending in -er, -ir, -oir, or -re" },
  de: { endings: ["n"], description: "a German infinitive ending in -n" },
};

function looksLikeInfinitive(value: string, language: LearningLanguage): boolean {
  const infinitive = normalizeForComparison(value);
  return INFINITIVE_RULES[language].endings.some((ending) => infinitive.endsWith(ending));
}

/**
 * Only Spanish adjectives show a plural by their ending. Adverbs have no plural,
 * and everyday ones end the same way ("más", "lejos", "detrás"). French masculine
 * singulars can end in -s or -x ("gris", "heureux") and German adjectives have
 * no plural of their own.
 */
function hasObviousPluralForm(value: string, wordType: WordType, language: LearningLanguage): boolean {
  if (language !== "es" || wordType !== "adjectives") return false;
  return normalizeForComparison(value)
    .split(/\s+/)
    .some((token) => token.endsWith("os") || token.endsWith("as"));
}

function startsWithCapital(value: string): boolean {
  return /^\p{Lu}/u.test(value.trim());
}

/**
 * Shared "min 1 / max N characters" rule so the generated-field validators don't
 * each re-spell the same length check (the entry/theme validators get it for free
 * via `collectThemeIssues`).
 */
function validateValueLength(params: {
  value: string;
  max: number;
  label: string;
  fieldName: string;
}): string[] {
  const trimmed = params.value.trim();
  if (trimmed.length < 1) {
    return [`${params.label}: ${params.fieldName} must be at least 1 character`];
  }
  if (trimmed.length > params.max) {
    return [`${params.label}: ${params.fieldName} must be at most ${params.max} characters`];
  }
  return [];
}

type WordTypeValue = {
  value: string;
  wordType: WordType;
  language: LearningLanguage;
  role: WordTypeRole;
  label: string;
};

function validateNounValue(
  value: string,
  language: LearningLanguage,
  role: WordTypeRole,
  fieldLabel: string
): string[] {
  const { definiteArticles, capitalizesNouns } = LEARNING_LANGUAGE_CONFIG[language];
  const article = getDefiniteArticle(value, language);
  if (article === null) {
    return [`${fieldLabel} must include a definite article (${definiteArticles.join("/")}).`];
  }

  const issues: string[] = [];
  const noun = value.slice(article.length);
  if (capitalizesNouns && !startsWithCapital(noun)) {
    issues.push(`${fieldLabel} must capitalize the noun.`);
  }

  const marker = getAnswerMarker(value);
  const isElided = article === FRENCH_ELIDED_ARTICLE;
  if (role === "answer" && isElided && marker !== "m" && marker !== "f") {
    issues.push(`${fieldLabel} must end with "(m)" or "(f)" because "l'" hides the gender.`);
  }
  if (hasCorrectAnswerMarker(value) && (role === "wrongAnswer" || !isElided)) {
    issues.push(`${fieldLabel} must not include a marker.`);
  }
  return issues;
}

function validateVerbValue(
  value: string,
  language: LearningLanguage,
  role: WordTypeRole,
  label: string,
  fieldLabel: string
): string[] {
  const issues: string[] = [];
  if (!looksLikeInfinitive(value, language)) {
    issues.push(`${fieldLabel} must be ${INFINITIVE_RULES[language].description}.`);
  }
  if (role === "wrongAnswer" && hasCorrectAnswerMarker(value)) {
    issues.push(`${label}: wrong answer must not include the "(Irr)" or "*" marker.`);
  }
  return issues;
}

function validateModifierValue(
  value: string,
  wordType: WordType,
  language: LearningLanguage,
  fieldLabel: string
): string[] {
  const issues: string[] = [];
  if (hasCorrectAnswerMarker(value)) {
    issues.push(`${fieldLabel} must not include the "(Irr)" or "*" marker.`);
  }
  if (hasObviousPluralForm(value, wordType, language)) {
    issues.push(`${fieldLabel} must not use an obvious plural form.`);
  }
  if (LEARNING_LANGUAGE_CONFIG[language].capitalizesNouns && startsWithCapital(value)) {
    issues.push(`${fieldLabel} must be lowercase.`);
  }
  return issues;
}

function validateWordTypeAnswerValue(params: WordTypeValue): string[] {
  const { wordType, language, role, label } = params;
  const value = params.value.trim();
  const fieldLabel = `${label}: ${role === "answer" ? "answer" : "wrong answer"}`;
  if (wordType === "nouns") return validateNounValue(value, language, role, fieldLabel);

  const issues =
    getDefiniteArticle(value, language) === null ? [] : [`${fieldLabel} must not include an article.`];
  return [...issues, ...(wordType === "verbs"
    ? validateVerbValue(value, language, role, label, fieldLabel)
    : validateModifierValue(value, wordType, language, fieldLabel))];
}

export function validateGeneratedTheme(
  words: ThemeWordInput[],
  wordType: WordType,
  language: LearningLanguage
): string[] {
  return [
    ...collectThemeIssues(words).map((issue) => formatThemeValidationIssue(issue)),
    ...words.flatMap((word, wordIndex) => [
      ...validateWordTypeAnswerValue({
        value: word.answer,
        wordType,
        language,
        role: "answer",
        label: `Word ${wordIndex + 1}`,
      }),
      ...word.wrongAnswers.flatMap((wrongAnswer, wrongIndex) =>
        validateWordTypeAnswerValue({
          value: wrongAnswer,
          wordType,
          language,
          role: "wrongAnswer",
          label: `Word ${wordIndex + 1} wrong answer ${wrongIndex + 1}`,
        })
      ),
    ]),
  ];
}

export function validateGeneratedWordEntry(
  entry: ThemeWordInput,
  wordType: WordType,
  language: LearningLanguage,
  wordLabel?: string
): string[] {
  const label = wordLabel ?? `Word "${entry.word}"`;
  return [
    ...collectThemeIssues([entry]).map((issue) =>
      formatThemeValidationIssue(issue, wordLabel ? { wordLabel } : undefined)
    ),
    ...validateWordTypeAnswerValue({
      value: entry.answer,
      wordType,
      language,
      role: "answer",
      label,
    }),
    ...entry.wrongAnswers.flatMap((wrongAnswer, wrongIndex) =>
      validateWordTypeAnswerValue({
        value: wrongAnswer,
        wordType,
        language,
        role: "wrongAnswer",
        label: `${label} wrong answer ${wrongIndex + 1}`,
      })
    ),
  ];
}

export function validateGeneratedAnswer(
  currentWord: string,
  generatedAnswer: string,
  currentWrongAnswers: string[],
  wordType: WordType,
  language: LearningLanguage
): string[] {
  const issues: string[] = [];
  const label = `Word "${currentWord}"`;

  issues.push(...validateValueLength({
    value: generatedAnswer,
    max: THEME_ANSWER_INPUT_MAX_LENGTH,
    label,
    fieldName: "answer",
  }));

  issues.push(...validateWordTypeAnswerValue({
    value: generatedAnswer,
    wordType,
    language,
    role: "answer",
    label,
  }));

  const comparableAnswer = normalizeForComparison(generatedAnswer);
  if (comparableAnswer !== "") {
    const matchingWrongAnswer = currentWrongAnswers.find(
      (wrongAnswer) => normalizeForComparison(wrongAnswer) === comparableAnswer
    );
    if (matchingWrongAnswer) {
      issues.push(
        `${label}: generated answer "${generatedAnswer}" matches wrong answer "${matchingWrongAnswer}" after normalization.`
      );
    }
  }

  return issues;
}

export function validateGeneratedWrongAnswer(
  currentWord: string,
  currentAnswer: string,
  currentWrongAnswers: string[],
  fieldIndex: number,
  generatedWrong: string,
  wordType: WordType,
  language: LearningLanguage
): string[] {
  const issues: string[] = [];
  const trimmedWrong = generatedWrong.trim();
  const label = `Word "${currentWord}"`;

  issues.push(...validateValueLength({
    value: generatedWrong,
    max: THEME_WRONG_ANSWER_INPUT_MAX_LENGTH,
    label,
    fieldName: `wrong answer ${fieldIndex + 1}`,
  }));

  issues.push(...validateWordTypeAnswerValue({
    value: generatedWrong,
    wordType,
    language,
    role: "wrongAnswer",
    label: `${label} wrong answer ${fieldIndex + 1}`,
  }));

  const comparableWrong = normalizeForComparison(generatedWrong);
  const comparableAnswer = normalizeForComparison(currentAnswer);
  if (trimmedWrong !== "" && comparableWrong === comparableAnswer && comparableAnswer !== "") {
    issues.push(
      `${label}: wrong answer "${generatedWrong}" matches the correct answer "${currentAnswer}" after normalization.`
    );
  }

  const duplicateWrong = currentWrongAnswers.find(
    (wrongAnswer, index) =>
      index !== fieldIndex &&
      normalizeForComparison(wrongAnswer) === comparableWrong &&
      comparableWrong !== ""
  );
  if (duplicateWrong) {
    issues.push(
      `${label}: wrong answers "${duplicateWrong}" and "${generatedWrong}" are duplicates after normalization.`
    );
  }

  return issues;
}

export function validateGeneratedWordsAgainstExisting(
  generatedWords: string[],
  existingWords: string[],
  matchPhrase: "an existing word" | "a previously rejected word" = "an existing word"
): string[] {
  const existingByComparable = new Map<string, string>();
  existingWords.forEach((word) => {
    const comparableWord = normalizeEnglishPrompt(word);
    if (comparableWord !== "" && !existingByComparable.has(comparableWord)) {
      existingByComparable.set(comparableWord, word);
    }
  });

  return generatedWords.flatMap((word, index) => {
    const matchingExistingWord = existingByComparable.get(normalizeEnglishPrompt(word));
    if (!matchingExistingWord) return [];
    return [
      `Word ${index + 1}: generated word "${word}" duplicates ${matchPhrase} "${matchingExistingWord}" after normalization.`,
    ];
  });
}

/**
 * A translated batch must describe the same items in the same order, or a duel
 * would ask one player about a different word than the other.
 */
export function validateItemsMatchReferences(
  generatedEnglish: string[],
  referenceEnglish: string[],
  itemLabel: "Word" | "Sentence"
): string[] {
  if (generatedEnglish.length !== referenceEnglish.length) {
    return [`Expected ${referenceEnglish.length} items, got ${generatedEnglish.length}.`];
  }
  return referenceEnglish.flatMap((english, index) =>
    normalizeEnglishPrompt(generatedEnglish[index]) === normalizeEnglishPrompt(english)
      ? []
      : [`${itemLabel} ${index + 1}: must be "${english}", got "${generatedEnglish[index]}".`]
  );
}
