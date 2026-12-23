// Prompt builders for /api/generate.
// Kept as pure functions (no OpenAI imports) so they are easy to test.

import { WRONG_ANSWER_COUNT } from "@/lib/generate/constants";
import {
  getWordTypeConfig,
  type WordType,
  type WordTypeConfig,
} from "@/lib/themes/wordTypes";
import { getLanguageName, type LearningLanguage } from "@/lib/languages";
import type { FieldType } from "@/lib/themes/api";

function formatRules(rules: readonly string[]): string {
  return rules.join("\n");
}

const WRONG_ANSWER_MARKER_RULE =
  'Wrong answers must NOT include the "(Irr)", "(m)", "(f)" or "*" markers';

function buildWrongAnswerRequirements(config: WordTypeConfig): string {
  return `- Wrong answers must be CHALLENGING and tricky:
  ${config.wrongAnswerStrategyRules.join("\n  ")}
  * NEVER use obviously wrong answers
  * All ${WRONG_ANSWER_COUNT} wrong answers for each word MUST be unique - NO DUPLICATES allowed
  * Every wrong answer must be strictly incorrect; ensure no wrong answer is identical to the correct ${config.answerLabel} provided in the 'answer' field
  * Wrong answers must NOT differ from the correct answer or from each other only by accents, diacritics, casing, spacing, or an "(Irr)" marker
  * ${WRONG_ANSWER_MARKER_RULE}`;
}

function buildWordOutputFormat(config: WordTypeConfig): string {
  return `OUTPUT FORMAT: JSON object with:
- word: ${config.englishWordExample}
- answer: ${config.answerLabel} (e.g., ${config.answerExample})
- wrongAnswers: Array of exactly ${WRONG_ANSWER_COUNT} challenging wrong ${config.wrongAnswerExampleLabel}`;
}

function buildThemeOutputFormat(wordCount: number, config: WordTypeConfig): string {
  return `OUTPUT FORMAT: JSON array of ${wordCount} objects, each with:
- word: ${config.englishWordExample}
- answer: ${config.answerLabel} (e.g., ${config.answerExample})
- wrongAnswers: Array of exactly ${WRONG_ANSWER_COUNT} challenging wrong ${config.wrongAnswerExampleLabel}`;
}

function buildAnswerOutputFormat(config: WordTypeConfig): string {
  return `OUTPUT FORMAT: JSON object with:
- answer: Better/corrected ${config.answerLabel}${config.correctAnswerMarkerNote ?? ""}`;
}

function buildWrongOutputFormat(config: WordTypeConfig): string {
  return `OUTPUT FORMAT: JSON object with:
- wrongAnswer: Single new challenging wrong ${config.wrongAnswerExampleLabel}`;
}

function buildAnswerAndWrongsOutputFormat(config: WordTypeConfig): string {
  return `OUTPUT FORMAT: JSON object with:
- answer: Correct ${config.answerLabel}${config.correctAnswerMarkerNote ?? ""}
- wrongAnswers: Array of exactly ${WRONG_ANSWER_COUNT} unique challenging wrong ${config.wrongAnswerExampleLabel}`;
}

function buildThemeUserMessage(themeName: string, count: number, wordType: WordType, language: LearningLanguage): string {
  const config = getWordTypeConfig(wordType, language);
  return `Generate ${count} ${config.themeSubject} for the theme "${themeName}".`;
}

export function buildGenerateThemeUserMessage(
  themeName: string,
  wordCount: number,
  wordType: WordType,
  language: LearningLanguage
): string {
  return buildThemeUserMessage(themeName, wordCount, wordType, language);
}

export function buildGenerateMoreWordsUserMessage(
  themeName: string,
  count: number,
  wordType: WordType,
  language: LearningLanguage
): string {
  const config = getWordTypeConfig(wordType, language);
  return `Generate ${count} new ${config.themeSubject} for the theme "${themeName}".`;
}

// ============================================================================
// Theme Generation Prompts
// ============================================================================

export function buildThemeSystemPrompt(
  themeName: string,
  wordCount: number,
  wordType: WordType,
  language: LearningLanguage,
  themePrompt?: string
): string {
  const config = getWordTypeConfig(wordType, language);
  const promptSpecification = themePrompt ? `\n- Focus specifically on: ${themePrompt}` : "";

  return `You are a ${config.languageName} language tutor creating vocabulary flashcards for English speakers learning ${config.languageName}.

TASK: Generate exactly ${wordCount} ${config.themeSubject} for the theme "${themeName}" with ${config.themeTaskTranslation}.

REQUIREMENTS:
- Each word must be an ${config.singularLabel === "noun" ? "English noun" : config.englishWordLabel} related to "${themeName}"${promptSpecification}
${formatRules(config.formatRules)}
- Each word needs exactly ${WRONG_ANSWER_COUNT} wrong answers (${config.wrongAnswerLabel})
${buildWrongAnswerRequirements(config)}
- All ${wordCount} ${config.pluralLabel === "nouns" ? "words" : config.pluralLabel} must be unique within this theme
- Focus on ${config.commonFocus}

${buildThemeOutputFormat(wordCount, config)}`;
}

// ============================================================================
// Field Regeneration Prompts
// ============================================================================

export function buildFieldSystemPrompt(
  fieldType: FieldType,
  themeName: string,
  currentWord: string,
  currentAnswer: string,
  currentWrongAnswers: string[],
  wordType: WordType,
  language: LearningLanguage,
  fieldIndex?: number,
  existingWords?: string[],
  rejectedWords?: string[],
  customInstructions?: string
): string {
  const config = getWordTypeConfig(wordType, language);
  const context = `
THEME: "${themeName}"
CURRENT WORD (English): ${currentWord}
CURRENT ANSWER (${config.languageName}): ${currentAnswer}
CURRENT WRONG ANSWERS (${config.languageName}): ${currentWrongAnswers.join(", ")}`;

  const basePrompt =
    fieldType === "word"
      ? buildWordFieldPrompt(themeName, currentWord, existingWords, rejectedWords, config)
      : fieldType === "answer"
        ? buildAnswerFieldPrompt(context, currentAnswer, config)
        : buildWrongFieldPrompt(context, currentAnswer, currentWrongAnswers, fieldIndex ?? 0, config);

  if (customInstructions?.trim()) {
    return `${basePrompt}

USER SPECIFICATIONS:
${customInstructions.trim()}`;
  }

  return basePrompt;
}

function buildWordFieldPrompt(
  themeName: string,
  currentWord: string,
  existingWords: string[] | undefined,
  rejectedWords: string[] | undefined,
  config: WordTypeConfig
): string {
  const existingWordsList = existingWords?.length ? existingWords.join(", ") : "(none)";
  const rejectedWordsList = rejectedWords?.length
    ? `\n\nREJECTED SUGGESTIONS (DO NOT REPEAT): ${rejectedWords.join(", ")}`
    : "";

  return `You generate vocabulary flashcards. Given a theme, you produce an ${config.englishWordLabel} with its correct ${config.answerLabel} and ${WRONG_ANSWER_COUNT} challenging wrong ${config.wrongAnswerShortLabel}.

TASK: Replace "${currentWord}" with a NEW ${config.englishWordLabel} for the theme "${themeName}".

EXISTING WORDS (DO NOT DUPLICATE): ${existingWordsList}${rejectedWordsList}

REQUIREMENTS:
- New word must be a different ${config.englishWordLabel} fitting the theme
- Must NOT duplicate any existing word or rejected suggestion
${formatRules(config.formatRules)}
- Include ${WRONG_ANSWER_COUNT} tricky wrong ${config.wrongAnswerShortLabel} (similar-sounding, subtle differences, plausible mistakes)
- ${WRONG_ANSWER_MARKER_RULE}
- All ${WRONG_ANSWER_COUNT} wrong answers MUST be unique - NO DUPLICATES allowed

${buildWordOutputFormat(config)}`;
}

function buildAnswerFieldPrompt(
  context: string,
  currentAnswer: string,
  config: WordTypeConfig
): string {
  return `You are a ${config.languageName} language tutor helping English speakers learn ${config.languageName}.

TASK: Provide a better ${config.answerLabel} for the ${config.englishWordLabel}.
${context}

The current answer "${currentAnswer}" needs to be replaced. Provide the most accurate ${config.answerLabel}.
${formatRules(config.formatRules)}

${buildAnswerOutputFormat(config)}`;
}

function buildWrongFieldPrompt(
  context: string,
  currentAnswer: string,
  currentWrongAnswers: string[],
  wrongIndex: number,
  config: WordTypeConfig
): string {
  const otherWrongs = currentWrongAnswers.filter((_, i) => i !== wrongIndex);

  return `You are a ${config.languageName} language tutor helping English speakers learn ${config.languageName}.

TASK: Generate a NEW challenging wrong ${config.answerLabel} to replace wrong answer #${wrongIndex + 1}.
${context}

The wrong answer "${currentWrongAnswers[wrongIndex]}" needs to be replaced.
Keep these other wrong answers: ${otherWrongs.join(", ")}

REQUIREMENTS for the new wrong answer:
- Must be CHALLENGING and tricky
${formatRules(config.regenerateWrongStrategyRules)}
- The new wrong answer MUST be strictly incorrect and different from the correct answer "${currentAnswer}"
- Must NOT duplicate any existing wrong answer

${buildWrongOutputFormat(config)}`;
}

// ============================================================================
// Regenerate For Word Prompt
// ============================================================================

export function buildRegenerateForWordPrompt(
  themeName: string,
  newWord: string,
  wordType: WordType,
  language: LearningLanguage
): string {
  const config = getWordTypeConfig(wordType, language);

  return `You are a ${config.languageName} language tutor creating vocabulary flashcards for English speakers learning ${config.languageName}.

TASK: Generate the correct ${config.answerLabel} and ${WRONG_ANSWER_COUNT} challenging wrong ${config.wrongAnswerShortLabel} for the ${config.englishWordLabel} "${newWord}" in the theme "${themeName}".

REQUIREMENTS:
${formatRules(config.formatRules)}
- Provide exactly ${WRONG_ANSWER_COUNT} wrong answers (${config.wrongAnswerLabel})
${buildWrongAnswerRequirements(config)}

${buildAnswerAndWrongsOutputFormat(config)}`;
}

// ============================================================================
// Add Word Prompt
// ============================================================================

export function buildAddWordPrompt(
  themeName: string,
  newWord: string,
  existingWords: string[],
  wordType: WordType,
  language: LearningLanguage
): string {
  const config = getWordTypeConfig(wordType, language);
  const existingWordsList = existingWords.length > 0 ? existingWords.join(", ") : "(none)";

  return `You are a ${config.languageName} language tutor creating vocabulary flashcards for English speakers learning ${config.languageName}.

TASK: Generate the correct ${config.answerLabel} and ${WRONG_ANSWER_COUNT} challenging wrong ${config.wrongAnswerShortLabel} for the ${config.englishWordLabel} "${newWord}" to add to the theme "${themeName}".

EXISTING WORDS IN THEME (for context): ${existingWordsList}

REQUIREMENTS:
${formatRules(config.formatRules)}
- Provide exactly ${WRONG_ANSWER_COUNT} wrong answers (${config.wrongAnswerLabel})
${buildWrongAnswerRequirements(config)}

${buildAnswerAndWrongsOutputFormat(config)}`;
}

// ============================================================================
// Human-Readable Summary Builders
// ============================================================================

export function buildWordFieldSummary(themeName: string, wordType: WordType, language: LearningLanguage): string {
  const config = getWordTypeConfig(wordType, language);
  return `Generate a new ${config.englishWordLabel} for your theme "${themeName}" with its ${config.answerLabel} and ${WRONG_ANSWER_COUNT} challenging wrong answers.`;
}

export function buildAnswerFieldSummary(currentWord: string, wordType: WordType, language: LearningLanguage): string {
  const config = getWordTypeConfig(wordType, language);
  return `Provide a better ${config.answerLabel} for "${currentWord}".`;
}

export function buildWrongFieldSummary(currentWord: string, wrongIndex: number, wordType: WordType, language: LearningLanguage): string {
  const config = getWordTypeConfig(wordType, language);
  return `Generate a new challenging wrong ${config.answerLabel} #${wrongIndex + 1} for "${currentWord}".`;
}

export function buildFieldSummary(
  fieldType: FieldType,
  themeName: string,
  currentWord: string,
  wordType: WordType,
  language: LearningLanguage,
  wrongIndex?: number
): string {
  if (fieldType === "word") {
    return buildWordFieldSummary(themeName, wordType, language);
  }
  if (fieldType === "answer") {
    return buildAnswerFieldSummary(currentWord, wordType, language);
  }
  return buildWrongFieldSummary(currentWord, wrongIndex ?? 0, wordType, language);
}

// ============================================================================
// Sentence Theme Generation Prompts
// ============================================================================

import {
  SENTENCE_DISTRACTOR_COUNT,
  SENTENCE_FORBIDDEN_PUNCTUATION,
  SENTENCE_MAX_TOKENS,
  SENTENCE_MIN_TOKENS,
} from "@/lib/themes/sentenceConstants";

/**
 * What each language needs on top of the shared round rules, so its sentences
 * split into fair tiles on whitespace.
 */
const SENTENCE_LANGUAGE_RULES: Record<LearningLanguage, readonly string[]> = {
  es: [],
  fr: [
    '- Elided words stay joined by a straight apostrophe and count as one word (e.g., "j\'ai", "l\'eau", "qu\'est-ce").',
    '- Write "?" and "!" directly after the last word, with no space before them.',
    '- Use informal "tu" unless the user prompt asks for formal French.',
  ],
  de: [
    "- Capitalize every noun, distractor nouns included. Keep all other words lowercase except the first one.",
    "- Never start a sentence with a noun or a name: its capital letter would give away the first tile.",
    '- Use one main clause and put the subject or question word first (e.g., "Ich gehe heute ins Kino." rather than "Heute gehe ich ins Kino."), so the tiles have one expected order.',
    "- Separable prefixes stand at the end as their own word (e.g., \"Ich stehe früh auf.\").",
    '- Use informal "du" unless the user prompt asks for formal German.',
  ],
};

function buildSentenceRoundRules(language: LearningLanguage): string {
  const languageName = getLanguageName(language);
  return [
    "- Each \"englishPrompt\" must be a short natural English sentence or phrase.",
    `- Each "targetSentence" must have ${SENTENCE_MIN_TOKENS}-${SENTENCE_MAX_TOKENS} space-separated ${languageName} words. Periods, exclamation points, and question marks may attach to words.`,
    `- Do NOT use any of these characters in the ${languageName} sentence: ${SENTENCE_FORBIDDEN_PUNCTUATION.join(" ")}`,
    `- Provide exactly ${SENTENCE_DISTRACTOR_COUNT} single-word ${languageName} "distractors" per round. Each distractor is one word with no spaces.`,
    `- Provide "wordMeanings" with exactly one short English meaning for each space-separated ${languageName} word, in order, as used in that sentence.`,
    "- Word meanings are per-word hints, not a literal slice of the fluent English prompt. Keep each one short.",
    `- Distractors must be unique and must not match (after accent/case normalization) any word in the ${languageName} sentence.`,
    `- All ${languageName} sentences across the theme must be unique after normalization.`,
    `- Default reading level: beginner / lower-intermediate ${languageName} unless the user prompt specifies otherwise.`,
    ...SENTENCE_LANGUAGE_RULES[language],
  ].join("\n");
}

export function buildSentenceThemeSystemPrompt(
  themeName: string,
  language: LearningLanguage,
  roundCount: number,
  themePrompt?: string
): string {
  const languageName = getLanguageName(language);
  const promptSpecification = themePrompt
    ? `\n- Focus specifically on: ${themePrompt}`
    : "";

  return `You are a ${languageName} language tutor creating sentence-building rounds for English speakers learning ${languageName}.

TASK: Generate exactly ${roundCount} sentence rounds for the theme "${themeName}".

Each round teaches one short ${languageName} sentence the learner builds from word tiles.

REQUIREMENTS:
${buildSentenceRoundRules(language)}${promptSpecification}

OUTPUT FORMAT: JSON object with a "rounds" array of exactly ${roundCount} objects. Each round object has:
- englishPrompt: short English sentence / phrase
- targetSentence: the ${SENTENCE_MIN_TOKENS}-${SENTENCE_MAX_TOKENS}-word ${languageName} sentence (space-separated)
- wordMeanings: array of one short English meaning for each space-separated ${languageName} word, in order
- distractors: array of exactly ${SENTENCE_DISTRACTOR_COUNT} single ${languageName} words used as wrong tiles`;
}

export function buildSentenceThemeUserMessage(themeName: string, language: LearningLanguage, roundCount: number): string {
  const languageName = getLanguageName(language);
  return `Generate ${roundCount} short ${languageName} sentence rounds for the theme "${themeName}".`;
}

export function buildGenerateMoreSentenceRoundsPrompt(
  themeName: string,
  language: LearningLanguage,
  roundCount: number,
  existingTargetSentences: string[]
): string {
  const languageName = getLanguageName(language);
  const existingList =
    existingTargetSentences.length > 0
      ? existingTargetSentences.join(" | ")
      : "(none)";
  return `You are a ${languageName} language tutor creating sentence-building rounds for English speakers learning ${languageName}.

TASK: Generate exactly ${roundCount} NEW sentence rounds for the theme "${themeName}".

EXISTING ${languageName.toUpperCase()} SENTENCES IN THE THEME (DO NOT DUPLICATE): ${existingList}

REQUIREMENTS:
${buildSentenceRoundRules(language)}
- None of the new ${languageName} sentences may duplicate (after normalization) any existing sentence above.

OUTPUT FORMAT: JSON object with a "rounds" array of exactly ${roundCount} objects. Each round object has:
- englishPrompt: short English sentence / phrase
- targetSentence: the ${SENTENCE_MIN_TOKENS}-${SENTENCE_MAX_TOKENS}-word ${languageName} sentence (space-separated)
- wordMeanings: array of one short English meaning for each space-separated ${languageName} word, in order
- distractors: array of exactly ${SENTENCE_DISTRACTOR_COUNT} single ${languageName} words used as wrong tiles`;
}

export function buildGenerateMoreSentenceRoundsUserMessage(
  themeName: string,
  language: LearningLanguage,
  roundCount: number
): string {
  const languageName = getLanguageName(language);
  return `Generate ${roundCount} more ${languageName} sentence rounds for the theme "${themeName}".`;
}

export function buildAddSentenceRoundPrompt(
  themeName: string,
  language: LearningLanguage,
  englishPrompt: string,
  existingTargetSentences: string[]
): string {
  const languageName = getLanguageName(language);
  const existingList =
    existingTargetSentences.length > 0
      ? existingTargetSentences.join(" | ")
      : "(none)";

  return `You are a ${languageName} language tutor creating one sentence-building round for English speakers learning ${languageName}.

TASK: Generate the ${languageName} sentence, word meanings, and distractor tiles for this English prompt in the theme "${themeName}".

ENGLISH PROMPT TO TRANSLATE: ${englishPrompt}

EXISTING ${languageName.toUpperCase()} SENTENCES IN THE THEME (DO NOT DUPLICATE): ${existingList}

REQUIREMENTS:
${buildSentenceRoundRules(language)}
- Keep "englishPrompt" exactly as: ${englishPrompt}
- The ${languageName} sentence must be a natural translation of the English prompt.
- The ${languageName} sentence must not duplicate (after normalization) any existing sentence above.

OUTPUT FORMAT: JSON object with a "rounds" array containing exactly 1 object. The object has:
- englishPrompt: exactly the English prompt above
- targetSentence: the ${SENTENCE_MIN_TOKENS}-${SENTENCE_MAX_TOKENS}-word ${languageName} sentence (space-separated)
- wordMeanings: array of one short English meaning for each space-separated ${languageName} word, in order
- distractors: array of exactly ${SENTENCE_DISTRACTOR_COUNT} single ${languageName} words used as wrong tiles`;
}

export function buildAddSentenceRoundUserMessage(
  themeName: string,
  language: LearningLanguage,
  englishPrompt: string
): string {
  const languageName = getLanguageName(language);
  return `Generate one ${languageName} sentence round for "${englishPrompt}" in the theme "${themeName}".`;
}

// ============================================================================
// Generate More Words Prompt
// ============================================================================

export function buildGenerateMoreWordsPrompt(
  themeName: string,
  count: number,
  existingWords: string[],
  wordType: WordType,
  language: LearningLanguage
): string {
  const config = getWordTypeConfig(wordType, language);
  const existingWordsList = existingWords.length > 0 ? existingWords.join(", ") : "(none)";

  return `You are a ${config.languageName} language tutor creating vocabulary flashcards for English speakers learning ${config.languageName}.

TASK: Generate exactly ${count} NEW ${config.themeSubject} for the theme "${themeName}" with ${config.themeTaskTranslation}.

EXISTING WORDS IN THEME (DO NOT DUPLICATE): ${existingWordsList}

REQUIREMENTS:
- Each word must be an ${config.singularLabel === "noun" ? "English noun" : config.englishWordLabel} related to "${themeName}"
${formatRules(config.formatRules)}
- Each word needs exactly ${WRONG_ANSWER_COUNT} wrong answers (${config.wrongAnswerLabel})
${buildWrongAnswerRequirements(config)}
- All ${count} new ${config.pluralLabel === "nouns" ? "words" : config.pluralLabel} must be unique and NOT duplicate any existing word
- Focus on ${config.commonFocus}

OUTPUT FORMAT: JSON object with "words" array containing ${count} objects, each with:
- word: ${config.englishWordExample}
- answer: ${config.answerLabel} (e.g., ${config.answerExample})
- wrongAnswers: Array of exactly ${WRONG_ANSWER_COUNT} challenging wrong ${config.wrongAnswerExampleLabel}`;
}

// ============================================================================
// Add Language Prompts
// ============================================================================

/** One existing item to translate, with a version already in the theme. */
export interface ReferenceTranslation {
  english: string;
  language: LearningLanguage;
  translation: string;
}

/**
 * English alone is ambiguous ("bill" is an invoice, a banknote or a beak), so
 * every item carries the translation the theme already uses.
 */
function buildReferenceList(references: readonly ReferenceTranslation[]): string {
  return references
    .map(
      ({ english, language, translation }, index) =>
        `${index + 1}. "${english}" (${getLanguageName(language)}: ${translation})`
    )
    .join("\n");
}

export function buildAddLanguageWordsPrompt(
  themeName: string,
  references: readonly ReferenceTranslation[],
  wordType: WordType,
  language: LearningLanguage
): string {
  const config = getWordTypeConfig(wordType, language);
  const count = references.length;

  return `You are a ${config.languageName} language tutor creating vocabulary flashcards for English speakers learning ${config.languageName}.

TASK: The theme "${themeName}" already exists in another language. Give each ${config.englishWordLabel} below its ${config.answerLabel} and ${WRONG_ANSWER_COUNT} challenging wrong ${config.wrongAnswerShortLabel}.

WORDS, each with the translation already in the theme:
${buildReferenceList(references)}

REQUIREMENTS:
- The existing translation shows which meaning of the English word is meant. Translate that meaning
- Return the words in the same order, with "word" copied exactly as written above
- Two players use the two languages side by side, so choose the everyday word a learner meets first
${formatRules(config.formatRules)}
- Each word needs exactly ${WRONG_ANSWER_COUNT} wrong answers (${config.wrongAnswerLabel})
${buildWrongAnswerRequirements(config)}

OUTPUT FORMAT: JSON object with "words" array containing ${count} objects, each with:
- word: the ${config.englishWordLabel} exactly as written above
- answer: ${config.answerLabel} (e.g., ${config.answerExample})
- wrongAnswers: Array of exactly ${WRONG_ANSWER_COUNT} challenging wrong ${config.wrongAnswerExampleLabel}`;
}

export function buildAddLanguageWordsUserMessage(
  themeName: string,
  count: number,
  language: LearningLanguage
): string {
  return `Add ${getLanguageName(language)} for ${count} words in the theme "${themeName}".`;
}

export function buildAddLanguageSentenceRoundsPrompt(
  themeName: string,
  references: readonly ReferenceTranslation[],
  language: LearningLanguage
): string {
  const languageName = getLanguageName(language);

  return `You are a ${languageName} language tutor creating sentence-building rounds for English speakers learning ${languageName}.

TASK: The theme "${themeName}" already exists in another language. Give each English prompt below its ${languageName} sentence, word meanings, and distractor tiles.

ENGLISH PROMPTS, each with the sentence already in the theme:
${buildReferenceList(references)}

REQUIREMENTS:
${buildSentenceRoundRules(language)}
- The existing sentence shows which meaning of the English prompt is meant. Write what a ${languageName} speaker would naturally say, not a word-for-word translation of it.
- Return the rounds in the same order, with "englishPrompt" copied exactly as written above.
- If the natural ${languageName} sentence is a single word, use a natural longer phrase with the same meaning.

OUTPUT FORMAT: JSON object with a "rounds" array of exactly ${references.length} objects. Each round object has:
- englishPrompt: the English prompt exactly as written above
- targetSentence: the ${SENTENCE_MIN_TOKENS}-${SENTENCE_MAX_TOKENS}-word ${languageName} sentence (space-separated)
- wordMeanings: array of one short English meaning for each space-separated ${languageName} word, in order
- distractors: array of exactly ${SENTENCE_DISTRACTOR_COUNT} single ${languageName} words used as wrong tiles`;
}

export function buildAddLanguageSentenceRoundsUserMessage(
  themeName: string,
  count: number,
  language: LearningLanguage
): string {
  return `Add ${getLanguageName(language)} for ${count} sentences in the theme "${themeName}".`;
}
