// JSON schemas for structured output from OpenAI (responses API json_schema format)

import { WRONG_ANSWER_COUNT } from "@/lib/generate/constants";
import { SENTENCE_DISTRACTOR_COUNT } from "@/lib/themes/sentenceConstants";

const wrongAnswersSchema = {
  type: "array" as const,
  items: { type: "string" as const },
  minItems: WRONG_ANSWER_COUNT,
  maxItems: WRONG_ANSWER_COUNT,
};

export const wordSchema = {
  type: "object" as const,
  properties: {
    word: { type: "string" as const },
    answer: { type: "string" as const },
    wrongAnswers: wrongAnswersSchema,
  },
  required: ["word", "answer", "wrongAnswers"],
  additionalProperties: false,
};

/** Exactly `wordCount` word entries: a new theme, or more words for an existing one. */
export function buildWordListSchema(wordCount: number) {
  return {
    type: "object" as const,
    properties: {
      words: {
        type: "array" as const,
        items: wordSchema,
        minItems: wordCount,
        maxItems: wordCount,
      },
    },
    required: ["words"],
    additionalProperties: false,
  };
}

export const answerSchema = {
  type: "object" as const,
  properties: {
    answer: { type: "string" as const },
  },
  required: ["answer"],
  additionalProperties: false,
};

export const wrongAnswerSchema = {
  type: "object" as const,
  properties: {
    wrongAnswer: { type: "string" as const },
  },
  required: ["wrongAnswer"],
  additionalProperties: false,
};

// Schema for regenerating answer + wrong answers for a manually edited word
export const answerAndWrongsSchema = {
  type: "object" as const,
  properties: {
    answer: { type: "string" as const },
    wrongAnswers: wrongAnswersSchema,
  },
  required: ["answer", "wrongAnswers"],
  additionalProperties: false,
};

const sentenceRoundSchema = {
  type: "object" as const,
  properties: {
    englishPrompt: { type: "string" as const },
    spanishSentence: { type: "string" as const },
    wordMeanings: {
      type: "array" as const,
      items: { type: "string" as const },
    },
    distractors: {
      type: "array" as const,
      items: { type: "string" as const },
      minItems: SENTENCE_DISTRACTOR_COUNT,
      maxItems: SENTENCE_DISTRACTOR_COUNT,
    },
  },
  required: ["englishPrompt", "spanishSentence", "wordMeanings", "distractors"],
  additionalProperties: false,
};

/** Exactly `roundCount` sentence rounds: a new theme, more rounds, or a single added round. */
export function buildSentenceRoundsSchema(roundCount: number) {
  return {
    type: "object" as const,
    properties: {
      rounds: {
        type: "array" as const,
        items: sentenceRoundSchema,
        minItems: roundCount,
        maxItems: roundCount,
      },
    },
    required: ["rounds"],
    additionalProperties: false,
  };
}
