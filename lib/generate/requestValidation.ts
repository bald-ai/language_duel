import {
  DEFAULT_THEME_WORD_COUNT,
  MAX_ADD_LANGUAGE_ITEM_COUNT,
  MAX_GENERATE_MORE_WORD_COUNT,
  MAX_THEME_GENERATION_WORD_COUNT,
  MIN_THEME_GENERATION_WORD_COUNT,
} from "@/lib/generate/constants";
import {
  CUSTOM_INSTRUCTIONS_MAX_LENGTH,
  THEME_ANSWER_INPUT_MAX_LENGTH,
  THEME_MAX_WRONG_ANSWER_COUNT,
  THEME_MIN_WRONG_ANSWER_COUNT,
  THEME_NAME_MAX_LENGTH,
  THEME_NAME_MIN_LENGTH,
  THEME_PROMPT_MAX_LENGTH,
  THEME_USER_FEEDBACK_MAX_LENGTH,
  THEME_WORD_INPUT_MAX_LENGTH,
  THEME_WRONG_ANSWER_INPUT_MAX_LENGTH,
} from "@/lib/themes/constants";
import {
  DEFAULT_WORD_TYPE,
  isWordType,
  WORD_TYPE_VALUES,
  type WordType,
} from "@/lib/themes/wordTypes";
import {
  DEFAULT_SENTENCE_GENERATION_ROUND_COUNT,
  SENTENCE_ENGLISH_PROMPT_MAX_LENGTH,
  SENTENCE_GENERATE_MORE_PICK_AND_PRUNE_ROUND_COUNT,
  SENTENCE_MAX_GENERATION_ROUND_COUNT,
  SENTENCE_MIN_GENERATION_ROUND_COUNT,
  SENTENCE_TARGET_TOKEN_MAX_LENGTH,
} from "@/lib/themes/sentenceConstants";
import {
  isLearningLanguage,
  LEARNING_LANGUAGES,
  type LearningLanguage,
} from "@/lib/languages";
import type { ReferenceTranslation } from "@/lib/generate/prompts";
import type { FieldType } from "@/lib/themes/api";
import { isRecord } from "@/lib/typeGuards";

const MAX_HISTORY_MESSAGES = 50;
const MAX_WORDS_ARRAY_ITEMS = 500;

type HistoryMessage = {
  role: "user" | "assistant";
  content: string;
};

export interface GenerateThemeRequest {
  type: "theme";
  /** The learning language being written; prompts stay in English. */
  language: LearningLanguage;
  themeName: string;
  themePrompt?: string;
  wordCount: number;
  wordType: WordType;
  history?: HistoryMessage[];
}

export interface RegenerateFieldRequest {
  type: "field";
  /** The learning language being written; prompts stay in English. */
  language: LearningLanguage;
  fieldType: FieldType;
  themeName: string;
  wordType: WordType;
  currentWord: string;
  currentAnswer: string;
  currentWrongAnswers: string[];
  fieldIndex?: number;
  existingWords?: string[];
  rejectedWords?: string[];
  history?: HistoryMessage[];
  customInstructions?: string;
}

export interface RegenerateForWordRequest {
  type: "regenerate-for-word";
  /** The learning language being written; prompts stay in English. */
  language: LearningLanguage;
  themeName: string;
  wordType: WordType;
  newWord: string;
}

export interface AddWordRequest {
  type: "add-word";
  /** The learning language being written; prompts stay in English. */
  language: LearningLanguage;
  themeName: string;
  wordType: WordType;
  newWord: string;
  existingWords: string[];
}

export interface GenerateMoreWordsRequest {
  type: "generate-more-words";
  /** The learning language being written; prompts stay in English. */
  language: LearningLanguage;
  themeName: string;
  wordType: WordType;
  count: number;
  existingWords: string[];
}

export interface GenerateSentenceThemeRequest {
  type: "sentence-theme";
  /** The learning language being written; prompts stay in English. */
  language: LearningLanguage;
  themeName: string;
  themePrompt?: string;
  roundCount: number;
  history?: HistoryMessage[];
}

export interface GenerateMoreSentenceRoundsRequest {
  type: "generate-more-sentence-rounds";
  /** The learning language being written; prompts stay in English. */
  language: LearningLanguage;
  themeName: string;
  roundCount: number;
  existingTargetSentences: string[];
}

export interface AddSentenceRoundRequest {
  type: "add-sentence-round";
  /** The learning language being written; prompts stay in English. */
  language: LearningLanguage;
  themeName: string;
  englishPrompt: string;
  existingEnglishPrompts: string[];
  existingTargetSentences: string[];
}

/** Write the given language for words a theme already has in another one. */
export interface AddLanguageWordsRequest {
  type: "add-language-words";
  language: LearningLanguage;
  themeName: string;
  wordType: WordType;
  references: ReferenceTranslation[];
}

/** Write the given language for sentences a theme already has in another one. */
export interface AddLanguageSentenceRoundsRequest {
  type: "add-language-sentence-rounds";
  language: LearningLanguage;
  themeName: string;
  references: ReferenceTranslation[];
}

export type GenerateRequest =
  | GenerateThemeRequest
  | RegenerateFieldRequest
  | RegenerateForWordRequest
  | AddWordRequest
  | GenerateMoreWordsRequest
  | GenerateSentenceThemeRequest
  | GenerateMoreSentenceRoundsRequest
  | AddSentenceRoundRequest
  | AddLanguageWordsRequest
  | AddLanguageSentenceRoundsRequest;

type ParseResult =
  | { ok: true; data: GenerateRequest }
  | { ok: false; error: string };

function parseTrimmedString(params: {
  value: unknown;
  field: string;
  min?: number;
  max: number;
}): string {
  const { value, field, min = 0, max } = params;
  if (typeof value !== "string") {
    throw new Error(`${field} must be a string`);
  }

  const normalized = value.trim();
  if (normalized.length < min) {
    throw new Error(`${field} must be at least ${min} character${min === 1 ? "" : "s"}`);
  }
  if (normalized.length > max) {
    throw new Error(`${field} must be at most ${max} characters`);
  }
  return normalized;
}

function parseWordType(value: unknown): WordType {
  if (value === undefined) return DEFAULT_WORD_TYPE;
  if (isWordType(value)) return value;
  throw new Error(`wordType must be one of: ${WORD_TYPE_VALUES.join(", ")}`);
}

function parseLanguage(value: unknown): LearningLanguage {
  if (isLearningLanguage(value)) return value;
  throw new Error(`language must be one of: ${LEARNING_LANGUAGES.join(", ")}`);
}

function parseHistory(value: unknown): HistoryMessage[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    throw new Error("history must be an array");
  }
  if (value.length > MAX_HISTORY_MESSAGES) {
    throw new Error(`history must contain at most ${MAX_HISTORY_MESSAGES} messages`);
  }

  return value.map((entry, index) => {
    if (!isRecord(entry)) {
      throw new Error(`history[${index}] must be an object`);
    }
    if (entry.role !== "user" && entry.role !== "assistant") {
      throw new Error(`history[${index}].role must be \"user\" or \"assistant\"`);
    }

    const maxLength =
      entry.role === "user"
        ? THEME_USER_FEEDBACK_MAX_LENGTH
        : THEME_USER_FEEDBACK_MAX_LENGTH * 2;
    const content = parseTrimmedString({
      value: entry.content,
      field: `history[${index}].content`,
      min: 1,
      max: maxLength,
    });
    return { role: entry.role, content };
  });
}

function parseStringArray(params: {
  value: unknown;
  field: string;
  maxItems?: number;
  minItems?: number;
  maxItemLength: number;
}): string[] {
  const {
    value,
    field,
    maxItems = MAX_WORDS_ARRAY_ITEMS,
    minItems = 0,
    maxItemLength,
  } = params;

  if (!Array.isArray(value)) {
    throw new Error(`${field} must be an array`);
  }
  if (value.length < minItems || value.length > maxItems) {
    throw new Error(`${field} must contain ${minItems}-${maxItems} items`);
  }

  return value.map((entry, index) =>
    parseTrimmedString({
      value: entry,
      field: `${field}[${index}]`,
      min: 1,
      max: maxItemLength,
    })
  );
}

function parseFieldIndex(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new Error("fieldIndex must be a non-negative integer");
  }
  if (value >= THEME_MAX_WRONG_ANSWER_COUNT) {
    throw new Error(
      `fieldIndex must be less than ${THEME_MAX_WRONG_ANSWER_COUNT}`
    );
  }
  return value;
}

function parseCount(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    !Number.isInteger(value)
  ) {
    throw new Error("count must be an integer");
  }
  if (value < 1 || value > MAX_GENERATE_MORE_WORD_COUNT) {
    throw new Error(`count must be between 1 and ${MAX_GENERATE_MORE_WORD_COUNT}`);
  }
  return value;
}

function parseThemeWordCount(value: unknown): number {
  if (value === undefined) {
    return DEFAULT_THEME_WORD_COUNT;
  }

  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    !Number.isInteger(value)
  ) {
    throw new Error("wordCount must be an integer");
  }

  if (value < MIN_THEME_GENERATION_WORD_COUNT || value > MAX_THEME_GENERATION_WORD_COUNT) {
    throw new Error(
      `wordCount must be between ${MIN_THEME_GENERATION_WORD_COUNT} and ${MAX_THEME_GENERATION_WORD_COUNT}`
    );
  }

  return value;
}

function parseThemeName(value: unknown): string {
  return parseTrimmedString({
    value,
    field: "themeName",
    min: THEME_NAME_MIN_LENGTH,
    max: THEME_NAME_MAX_LENGTH,
  });
}

function parseThemePrompt(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  const prompt = parseTrimmedString({
    value,
    field: "themePrompt",
    max: THEME_PROMPT_MAX_LENGTH,
  });
  return prompt || undefined;
}

function parseCustomInstructions(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  const instructions = parseTrimmedString({
    value,
    field: "customInstructions",
    max: CUSTOM_INSTRUCTIONS_MAX_LENGTH,
  });
  return instructions || undefined;
}

function parseThemeRequest(body: Record<string, unknown>): GenerateThemeRequest {
  return {
    type: "theme",
    language: parseLanguage(body.language),
    themeName: parseThemeName(body.themeName),
    themePrompt: parseThemePrompt(body.themePrompt),
    wordCount: parseThemeWordCount(body.wordCount),
    wordType: parseWordType(body.wordType),
    history: parseHistory(body.history),
  };
}

function parseFieldRequest(body: Record<string, unknown>): RegenerateFieldRequest {
  if (
    body.fieldType !== "word" &&
    body.fieldType !== "answer" &&
    body.fieldType !== "wrong"
  ) {
    throw new Error("fieldType must be \"word\", \"answer\", or \"wrong\"");
  }

  const currentWrongAnswers = parseStringArray({
    value: body.currentWrongAnswers,
    field: "currentWrongAnswers",
    minItems: THEME_MIN_WRONG_ANSWER_COUNT,
    maxItems: THEME_MAX_WRONG_ANSWER_COUNT,
    maxItemLength: THEME_WRONG_ANSWER_INPUT_MAX_LENGTH,
  });
  const fieldIndex = parseFieldIndex(body.fieldIndex);

  validateWrongFieldIndex(body.fieldType, fieldIndex, currentWrongAnswers.length);

  return {
    type: "field",
    language: parseLanguage(body.language),
    fieldType: body.fieldType,
    themeName: parseThemeName(body.themeName),
    wordType: parseWordType(body.wordType),
    currentWord: parseTrimmedString({
      value: body.currentWord,
      field: "currentWord",
      min: 1,
      max: THEME_WORD_INPUT_MAX_LENGTH,
    }),
    currentAnswer: parseTrimmedString({
      value: body.currentAnswer,
      field: "currentAnswer",
      min: 1,
      max: THEME_ANSWER_INPUT_MAX_LENGTH,
    }),
    currentWrongAnswers,
    fieldIndex,
    existingWords:
      body.existingWords === undefined
        ? undefined
        : parseStringArray({
            value: body.existingWords,
            field: "existingWords",
            maxItemLength: THEME_WORD_INPUT_MAX_LENGTH,
          }),
    rejectedWords:
      body.rejectedWords === undefined
        ? undefined
        : parseStringArray({
            value: body.rejectedWords,
            field: "rejectedWords",
            maxItemLength: THEME_WORD_INPUT_MAX_LENGTH,
          }),
    history: parseHistory(body.history),
    customInstructions: parseCustomInstructions(body.customInstructions),
  };
}

function parseRegenerateForWordRequest(
  body: Record<string, unknown>
): RegenerateForWordRequest {
  return {
    type: "regenerate-for-word",
    language: parseLanguage(body.language),
    themeName: parseThemeName(body.themeName),
    wordType: parseWordType(body.wordType),
    newWord: parseTrimmedString({
      value: body.newWord,
      field: "newWord",
      min: 1,
      max: THEME_WORD_INPUT_MAX_LENGTH,
    }),
  };
}

function parseAddWordRequest(body: Record<string, unknown>): AddWordRequest {
  return {
    type: "add-word",
    language: parseLanguage(body.language),
    themeName: parseThemeName(body.themeName),
    wordType: parseWordType(body.wordType),
    newWord: parseTrimmedString({
      value: body.newWord,
      field: "newWord",
      min: 1,
      max: THEME_WORD_INPUT_MAX_LENGTH,
    }),
    existingWords: parseStringArray({
      value: body.existingWords,
      field: "existingWords",
      maxItemLength: THEME_WORD_INPUT_MAX_LENGTH,
    }),
  };
}

function parseGenerateMoreWordsRequest(
  body: Record<string, unknown>
): GenerateMoreWordsRequest {
  return {
    type: "generate-more-words",
    language: parseLanguage(body.language),
    themeName: parseThemeName(body.themeName),
    wordType: parseWordType(body.wordType),
    count: parseCount(body.count),
    existingWords: parseStringArray({
      value: body.existingWords,
      field: "existingWords",
      maxItemLength: THEME_WORD_INPUT_MAX_LENGTH,
    }),
  };
}

// Allow Pick & Prune to over-generate beyond the user-facing cap. The plan
// over-generates by 100% so the upper bound is 2x the user max.
const SENTENCE_OVERGENERATION_MAX =
  SENTENCE_MAX_GENERATION_ROUND_COUNT * 2;

function parseSentenceOverGenerationCount(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    !Number.isInteger(value)
  ) {
    throw new Error("roundCount must be an integer");
  }
  if (
    value < SENTENCE_MIN_GENERATION_ROUND_COUNT ||
    value > SENTENCE_OVERGENERATION_MAX
  ) {
    throw new Error(
      `roundCount must be between ${SENTENCE_MIN_GENERATION_ROUND_COUNT} and ${SENTENCE_OVERGENERATION_MAX}`
    );
  }
  return value;
}

function parseGenerateMoreRoundCount(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    !Number.isInteger(value)
  ) {
    throw new Error("roundCount must be an integer");
  }
  if (
    value < 1 ||
    value > SENTENCE_GENERATE_MORE_PICK_AND_PRUNE_ROUND_COUNT
  ) {
    throw new Error(
      `roundCount must be between 1 and ${SENTENCE_GENERATE_MORE_PICK_AND_PRUNE_ROUND_COUNT}`
    );
  }
  return value;
}

function parseExistingTargetSentences(value: unknown): string[] {
  return parseStringArray({
    value,
    field: "existingTargetSentences",
    maxItemLength: TARGET_SENTENCE_MAX_LENGTH,
  });
}

function parseExistingEnglishPrompts(value: unknown): string[] {
  return parseStringArray({
    value,
    field: "existingEnglishPrompts",
    maxItemLength: SENTENCE_ENGLISH_PROMPT_MAX_LENGTH,
  });
}

function parseSentenceThemeRequest(body: Record<string, unknown>): GenerateSentenceThemeRequest {
  return {
    type: "sentence-theme",
    language: parseLanguage(body.language),
    themeName: parseThemeName(body.themeName),
    themePrompt: parseThemePrompt(body.themePrompt),
    roundCount: body.roundCount === undefined
      ? DEFAULT_SENTENCE_GENERATION_ROUND_COUNT
      : parseSentenceOverGenerationCount(body.roundCount),
    history: parseHistory(body.history),
  };
}

function parseGenerateMoreSentenceRoundsRequest(
  body: Record<string, unknown>
): GenerateMoreSentenceRoundsRequest {
  return {
    type: "generate-more-sentence-rounds",
    language: parseLanguage(body.language),
    themeName: parseThemeName(body.themeName),
    roundCount: parseGenerateMoreRoundCount(body.roundCount),
    existingTargetSentences: parseExistingTargetSentences(body.existingTargetSentences),
  };
}

function parseAddSentenceRoundRequest(
  body: Record<string, unknown>
): AddSentenceRoundRequest {
  return {
    type: "add-sentence-round",
    language: parseLanguage(body.language),
    themeName: parseThemeName(body.themeName),
    englishPrompt: parseTrimmedString({
      value: body.englishPrompt,
      field: "englishPrompt",
      min: 1,
      max: SENTENCE_ENGLISH_PROMPT_MAX_LENGTH,
    }),
    existingEnglishPrompts: parseExistingEnglishPrompts(body.existingEnglishPrompts),
    existingTargetSentences: parseExistingTargetSentences(body.existingTargetSentences),
  };
}

const TARGET_SENTENCE_MAX_LENGTH =
  SENTENCE_ENGLISH_PROMPT_MAX_LENGTH + SENTENCE_TARGET_TOKEN_MAX_LENGTH * 4;

function parseReferences(
  value: unknown,
  limits: { english: number; translation: number }
): ReferenceTranslation[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_ADD_LANGUAGE_ITEM_COUNT) {
    throw new Error(`references must contain 1-${MAX_ADD_LANGUAGE_ITEM_COUNT} items`);
  }
  return value.map((entry, index) => {
    if (!isRecord(entry)) throw new Error(`references[${index}] must be an object`);
    return {
      english: parseTrimmedString({
        value: entry.english,
        field: `references[${index}].english`,
        min: 1,
        max: limits.english,
      }),
      language: parseLanguage(entry.language),
      translation: parseTrimmedString({
        value: entry.translation,
        field: `references[${index}].translation`,
        min: 1,
        max: limits.translation,
      }),
    };
  });
}

function parseAddLanguageWordsRequest(body: Record<string, unknown>): AddLanguageWordsRequest {
  return {
    type: "add-language-words",
    language: parseLanguage(body.language),
    themeName: parseThemeName(body.themeName),
    wordType: parseWordType(body.wordType),
    references: parseReferences(body.references, {
      english: THEME_WORD_INPUT_MAX_LENGTH,
      translation: THEME_ANSWER_INPUT_MAX_LENGTH,
    }),
  };
}

function parseAddLanguageSentenceRoundsRequest(
  body: Record<string, unknown>
): AddLanguageSentenceRoundsRequest {
  return {
    type: "add-language-sentence-rounds",
    language: parseLanguage(body.language),
    themeName: parseThemeName(body.themeName),
    references: parseReferences(body.references, {
      english: SENTENCE_ENGLISH_PROMPT_MAX_LENGTH,
      translation: TARGET_SENTENCE_MAX_LENGTH,
    }),
  };
}

const REQUEST_PARSERS = new Map<string, (body: Record<string, unknown>) => GenerateRequest>(
  Object.entries({
    theme: parseThemeRequest,
    field: parseFieldRequest,
    "regenerate-for-word": parseRegenerateForWordRequest,
    "add-word": parseAddWordRequest,
    "generate-more-words": parseGenerateMoreWordsRequest,
    "sentence-theme": parseSentenceThemeRequest,
    "generate-more-sentence-rounds": parseGenerateMoreSentenceRoundsRequest,
    "add-sentence-round": parseAddSentenceRoundRequest,
    "add-language-words": parseAddLanguageWordsRequest,
    "add-language-sentence-rounds": parseAddLanguageSentenceRoundsRequest,
  } satisfies Record<GenerateRequest["type"], (body: Record<string, unknown>) => GenerateRequest>)
);

export function parseGenerateRequest(payload: unknown): ParseResult {
  if (!isRecord(payload)) {
    return { ok: false, error: "Request body must be an object" };
  }

  if (typeof payload.type !== "string") {
    return { ok: false, error: "type is required" };
  }

  try {
    const parse = REQUEST_PARSERS.get(payload.type);
    if (!parse) return { ok: false, error: "Invalid request type" };
    return { ok: true, data: parse(payload) };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Invalid generate request";
    return { ok: false, error: message };
  }
}

function validateWrongFieldIndex(fieldType: RegenerateFieldRequest["fieldType"], fieldIndex: number | undefined, answerCount: number) {
  if (fieldType === "wrong") {
    if (fieldIndex === undefined) {
      throw new Error("fieldIndex is required when fieldType is \"wrong\"");
    }
    if (fieldIndex >= answerCount) {
      throw new Error("fieldIndex must reference an existing wrong answer");
    }
  }

}
