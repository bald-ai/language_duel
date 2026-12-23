import type { ConvexHttpClient } from "convex/browser";
import {
  buildAddSentenceRoundPrompt,
  buildAddSentenceRoundUserMessage,
  buildAddWordPrompt,
  buildFieldSystemPrompt,
  buildGenerateMoreSentenceRoundsPrompt,
  buildGenerateMoreSentenceRoundsUserMessage,
  buildGenerateMoreWordsPrompt,
  buildGenerateMoreWordsUserMessage,
  buildGenerateThemeUserMessage,
  buildRegenerateForWordPrompt,
  buildSentenceThemeSystemPrompt,
  buildSentenceThemeUserMessage,
  buildThemeSystemPrompt,
} from "@/lib/generate/prompts";
import {
  answerAndWrongsSchema,
  answerSchema,
  buildSentenceRoundsSchema,
  buildWordListSchema,
  wordSchema,
  wrongAnswerSchema,
} from "@/lib/generate/schemas";
import { WRONG_ANSWER_COUNT } from "@/lib/generate/constants";
import {
  LLM_ADD_WORD_CREDITS,
  LLM_ADD_SENTENCE_CREDITS,
  LLM_FIELD_REGEN_CREDITS,
  LLM_GENERATE_MORE_SENTENCES_CREDITS,
  LLM_GENERATE_MORE_WORDS_CREDITS,
  LLM_SENTENCE_THEME_CREDITS,
  LLM_SINGLE_WORD_REGEN_CREDITS,
  LLM_WORD_THEME_CREDITS,
} from "@/lib/credits/constants";
import { type GenerateRequest } from "@/lib/generate/requestValidation";
import { getAuthedConvexClient } from "@/lib/api/convexClient";
import { consumeCredits, refundCredits } from "@/lib/api/credits";
import type { WordType } from "@/lib/themes/wordTypes";
import type { ThemeWordInput } from "@/lib/themes/serverValidation";
import type { SentenceRoundInput } from "@/lib/themes/sentenceTypes";
import {
  collectSentenceRoundIssues,
  formatSentenceRoundIssue,
  validateGeneratedSentenceRoundsAgainstExisting,
} from "@/lib/themes/sentenceValidation";
import {
  buildMessages,
  buildRetryMessages,
  callOpenAIJson,
  createOpenAIClient,
  type JsonSchema,
} from "./openaiAdapter";
import {
  creditFailureResponse,
  generationSuccessResponse,
  validationFailureResponse,
} from "./responses";
import {
  validateGeneratedAnswer,
  validateGeneratedTheme,
  validateGeneratedWordEntry,
  validateGeneratedWordsAgainstExisting,
  validateGeneratedWrongAnswer,
} from "@/lib/generate/semanticValidation";
import { normalizeForComparison } from "@/lib/stringUtils";

type OpenAIClient = ReturnType<typeof createOpenAIClient>;

type WordWithChoices = { word: string; answer: string; wrongAnswers: string[] };
type AnswerOnly = { answer: string };
type WrongAnswerOnly = { wrongAnswer: string };
type FieldGeneratedData = WordWithChoices | AnswerOnly | WrongAnswerOnly;
type AnswerAndWrongs = { answer: string; wrongAnswers: string[] };

function validateEnglishPromptAgainstExisting(
  englishPrompt: string,
  existingEnglishPrompts: string[]
): string[] {
  const promptKey = normalizeForComparison(englishPrompt);
  if (promptKey === "") return [];

  const matchingExisting = existingEnglishPrompts.find(
    (existingPrompt) => normalizeForComparison(existingPrompt) === promptKey
  );
  if (!matchingExisting) return [];

  return [
    `Sentence 1: English prompt "${englishPrompt}" duplicates existing sentence prompt "${matchingExisting}" after normalization.`,
  ];
}

/**
 * One generate→validate→retry-once→validate pipeline, shared by every request
 * type. Each request `type` only builds a `GenerationSpec` describing its prompt,
 * schema, validation, and how to shape the success payload.
 */
type GenerationSpec<T> = {
  systemPrompt: string;
  userMessage: string;
  history?: { role: "user" | "assistant"; content: string }[];
  schemaName: string;
  schema: JsonSchema;
  /** Problems visible in the request itself, reported before any credit is spent. */
  requestIssues?: string[];
  validate: (parsed: T) => string[];
  toResponseData: (parsed: T) => unknown;
  retryInstruction: string;
};

async function runGeneration<T>(
  openai: OpenAIClient,
  spec: GenerationSpec<T>
): Promise<{ parsed: T; issues: string[] }> {
  let parsed = await callOpenAIJson<T>(openai, {
    messages: buildMessages({
      systemPrompt: spec.systemPrompt,
      userMessage: spec.userMessage,
      history: spec.history,
    }),
    schemaName: spec.schemaName,
    schema: spec.schema,
  });

  let issues = spec.validate(parsed);
  if (issues.length > 0) {
    parsed = await callOpenAIJson<T>(openai, {
      messages: buildRetryMessages({
        systemPrompt: spec.systemPrompt,
        userMessage: spec.userMessage,
        history: spec.history,
        parsed,
        validationIssues: issues,
        retryInstruction: spec.retryInstruction,
      }),
      schemaName: spec.schemaName,
      schema: spec.schema,
    });
    issues = spec.validate(parsed);
  }

  return { parsed, issues };
}

async function generateAndRespond<T>(
  convexClient: ConvexHttpClient,
  creditCost: number,
  spec: GenerationSpec<T>
) {
  if (spec.requestIssues?.length) {
    return validationFailureResponse({
      validationIssues: spec.requestIssues,
      prompt: spec.systemPrompt,
      status: 400,
    });
  }

  let creditTransaction: Awaited<ReturnType<typeof consumeCredits>>;
  try {
    creditTransaction = await consumeCredits(convexClient, "llm", creditCost);
  } catch (error) {
    return creditFailureResponse(error);
  }

  let result: { parsed: T; issues: string[] };
  try {
    result = await runGeneration(createOpenAIClient(), spec);
  } catch (error) {
    await refundCredits(convexClient, creditTransaction);
    throw error;
  }

  if (result.issues.length > 0) {
    await refundCredits(convexClient, creditTransaction);
    return validationFailureResponse({
      validationIssues: result.issues,
      prompt: spec.systemPrompt,
      status: 502,
    });
  }

  return generationSuccessResponse(spec.toResponseData(result.parsed), spec.systemPrompt);
}

/** Shared spec for the two single-word flows (`add-word`, `regenerate-for-word`). */
function buildWordEntrySpec(params: {
  systemPrompt: string;
  newWord: string;
  wordType: WordType;
  toResponseData: (parsed: AnswerAndWrongs) => unknown;
}): GenerationSpec<AnswerAndWrongs> {
  const { systemPrompt, newWord, wordType, toResponseData } = params;
  const wordLabel = `Word "${newWord}"`;
  return {
    systemPrompt,
    userMessage: `Generate the Spanish translation and ${WRONG_ANSWER_COUNT} wrong answers for "${newWord}".`,
    schemaName: "answer_and_wrongs",
    schema: answerAndWrongsSchema,
    validate: (parsed) =>
      validateGeneratedWordEntry(
        { word: newWord, answer: parsed.answer, wrongAnswers: parsed.wrongAnswers },
        wordType,
        wordLabel
      ),
    toResponseData,
    retryInstruction:
      "The previous result is invalid. Regenerate the answer and wrong answers and fix these issues:",
  };
}

function buildFieldSpec(
  body: Extract<GenerateRequest, { type: "field" }>
): GenerationSpec<FieldGeneratedData> {
  const {
    fieldType,
    themeName,
    wordType,
    currentWord,
    currentAnswer,
    currentWrongAnswers,
    fieldIndex,
    existingWords,
    rejectedWords,
    history,
    customInstructions,
  } = body;

  const systemPrompt = buildFieldSystemPrompt(
    fieldType,
    themeName,
    currentWord,
    currentAnswer,
    currentWrongAnswers,
    wordType,
    fieldIndex,
    existingWords,
    rejectedWords,
    customInstructions
  );

  let schema: JsonSchema;
  let schemaName: string;
  if (fieldType === "word") {
    schema = wordSchema;
    schemaName = "new_word";
  } else if (fieldType === "answer") {
    schema = answerSchema;
    schemaName = "new_answer";
  } else {
    schema = wrongAnswerSchema;
    schemaName = "new_wrong_answer";
  }

  const fieldNoun = fieldType === "wrong" ? "wrong answer" : fieldType;

  return {
    systemPrompt,
    userMessage: `Generate the new ${fieldNoun}.`,
    history,
    schemaName,
    schema,
    validate: (data) => {
      if (fieldType === "word") {
        const generatedWord = data as WordWithChoices;
        return [
          ...validateGeneratedWordEntry(generatedWord, wordType),
          ...validateGeneratedWordsAgainstExisting(
            [generatedWord.word],
            existingWords || [],
            "an existing word"
          ),
          ...validateGeneratedWordsAgainstExisting(
            [generatedWord.word],
            rejectedWords || [],
            "a previously rejected word"
          ),
        ];
      }
      if (fieldType === "answer") {
        return validateGeneratedAnswer(
          currentWord,
          (data as AnswerOnly).answer,
          currentWrongAnswers,
          wordType
        );
      }
      return validateGeneratedWrongAnswer(
        currentWord,
        currentAnswer,
        currentWrongAnswers,
        fieldIndex as number,
        (data as WrongAnswerOnly).wrongAnswer,
        wordType
      );
    },
    toResponseData: (data) => data,
    retryInstruction: `The previous result is invalid. Regenerate the ${fieldNoun} and fix these issues:`,
  };
}

function buildThemeSpec(
  body: Extract<GenerateRequest, { type: "theme" }>
): GenerationSpec<{ words: ThemeWordInput[] }> {
  return {
    systemPrompt: buildThemeSystemPrompt(
      body.themeName,
      body.wordCount,
      body.wordType,
      body.themePrompt
    ),
    userMessage: buildGenerateThemeUserMessage(body.themeName, body.wordCount, body.wordType),
    history: body.history,
    schemaName: "theme_words",
    schema: buildWordListSchema(body.wordCount),
    validate: (parsed) => validateGeneratedTheme(parsed.words, body.wordType),
    toResponseData: (parsed) => parsed.words,
    retryInstruction:
      "The previous result is invalid. Regenerate the full theme and fix these issues:",
  };
}

function buildRegenerateForWordSpec(
  body: Extract<GenerateRequest, { type: "regenerate-for-word" }>
): GenerationSpec<AnswerAndWrongs> {
  return buildWordEntrySpec({
    systemPrompt: buildRegenerateForWordPrompt(body.themeName, body.newWord, body.wordType),
    newWord: body.newWord,
    wordType: body.wordType,
    toResponseData: (parsed) => parsed,
  });
}

function buildAddWordSpec(
  body: Extract<GenerateRequest, { type: "add-word" }>
): GenerationSpec<AnswerAndWrongs> {
  return {
    ...buildWordEntrySpec({
      systemPrompt: buildAddWordPrompt(
        body.themeName,
        body.newWord,
        body.existingWords,
        body.wordType
      ),
      newWord: body.newWord,
      wordType: body.wordType,
      toResponseData: (parsed) => ({
        word: body.newWord,
        answer: parsed.answer,
        wrongAnswers: parsed.wrongAnswers,
      }),
    }),
    requestIssues: validateGeneratedWordsAgainstExisting(
      [body.newWord],
      body.existingWords,
      "an existing word"
    ),
  };
}

function validateNewSentenceRounds(
  rounds: SentenceRoundInput[],
  existingSpanishSentences: string[]
): string[] {
  return [
    ...collectSentenceRoundIssues(rounds, { requireWordMeanings: true }).map(
      formatSentenceRoundIssue
    ),
    ...validateGeneratedSentenceRoundsAgainstExisting(rounds, existingSpanishSentences),
  ];
}

function buildSentenceThemeSpec(
  body: Extract<GenerateRequest, { type: "sentence-theme" }>
): GenerationSpec<{ rounds: SentenceRoundInput[] }> {
  return {
    systemPrompt: buildSentenceThemeSystemPrompt(body.themeName, body.roundCount, body.themePrompt),
    userMessage: buildSentenceThemeUserMessage(body.themeName, body.roundCount),
    history: body.history,
    schemaName: "sentence_theme_rounds",
    schema: buildSentenceRoundsSchema(body.roundCount),
    validate: (parsed) => validateNewSentenceRounds(parsed.rounds, []),
    toResponseData: (parsed) => parsed.rounds,
    retryInstruction:
      "The previous result is invalid. Regenerate all sentence rounds and fix these issues:",
  };
}

function buildGenerateMoreSentenceRoundsSpec(
  body: Extract<GenerateRequest, { type: "generate-more-sentence-rounds" }>
): GenerationSpec<{ rounds: SentenceRoundInput[] }> {
  return {
    systemPrompt: buildGenerateMoreSentenceRoundsPrompt(
      body.themeName,
      body.roundCount,
      body.existingSpanishSentences
    ),
    userMessage: buildGenerateMoreSentenceRoundsUserMessage(body.themeName, body.roundCount),
    schemaName: "more_sentence_rounds",
    schema: buildSentenceRoundsSchema(body.roundCount),
    validate: (parsed) => validateNewSentenceRounds(parsed.rounds, body.existingSpanishSentences),
    toResponseData: (parsed) => parsed.rounds,
    retryInstruction:
      "The previous result is invalid. Regenerate all sentence rounds and fix these issues:",
  };
}

function buildAddSentenceRoundSpec(
  body: Extract<GenerateRequest, { type: "add-sentence-round" }>
): GenerationSpec<{ rounds: SentenceRoundInput[] }> {
  // The player's own English wording is kept whatever the model returned.
  const withRequestedPrompt = (round: SentenceRoundInput): SentenceRoundInput => ({
    ...round,
    englishPrompt: body.englishPrompt,
    freeWordPositions: [],
  });

  return {
    systemPrompt: buildAddSentenceRoundPrompt(
      body.themeName,
      body.englishPrompt,
      body.existingSpanishSentences
    ),
    userMessage: buildAddSentenceRoundUserMessage(body.themeName, body.englishPrompt),
    schemaName: "add_sentence_round",
    schema: buildSentenceRoundsSchema(1),
    requestIssues: validateEnglishPromptAgainstExisting(
      body.englishPrompt,
      body.existingEnglishPrompts
    ),
    validate: (parsed) => {
      const round = parsed.rounds[0];
      return round
        ? validateNewSentenceRounds([withRequestedPrompt(round)], body.existingSpanishSentences)
        : ["Sentence 1: generated sentence round is missing"];
    },
    toResponseData: (parsed) => withRequestedPrompt(parsed.rounds[0]),
    retryInstruction:
      "The previous result is invalid. Regenerate the sentence round and fix these issues:",
  };
}

function buildGenerateMoreSpec(
  body: Extract<GenerateRequest, { type: "generate-more-words" }>
): GenerationSpec<{ words: WordWithChoices[] }> {
  return {
    systemPrompt: buildGenerateMoreWordsPrompt(
      body.themeName,
      body.count,
      body.existingWords,
      body.wordType
    ),
    userMessage: buildGenerateMoreWordsUserMessage(body.themeName, body.count, body.wordType),
    schemaName: "more_words",
    schema: buildWordListSchema(body.count),
    validate: (parsed) => [
      ...validateGeneratedTheme(parsed.words, body.wordType),
      ...validateGeneratedWordsAgainstExisting(
        parsed.words.map((word) => word.word),
        body.existingWords,
        "an existing word"
      ),
    ],
    toResponseData: (parsed) => parsed.words,
    retryInstruction:
      "The previous result is invalid. Regenerate all more-words and fix these issues:",
  };
}

export const GENERATION_CREDIT_COSTS: Record<GenerateRequest["type"], number> = {
  theme: LLM_WORD_THEME_CREDITS,
  "sentence-theme": LLM_SENTENCE_THEME_CREDITS,
  "generate-more-words": LLM_GENERATE_MORE_WORDS_CREDITS,
  "generate-more-sentence-rounds": LLM_GENERATE_MORE_SENTENCES_CREDITS,
  "add-sentence-round": LLM_ADD_SENTENCE_CREDITS,
  field: LLM_FIELD_REGEN_CREDITS,
  "regenerate-for-word": LLM_SINGLE_WORD_REGEN_CREDITS,
  "add-word": LLM_ADD_WORD_CREDITS,
};

export async function handleGenerateRequest(body: GenerateRequest) {
  let client: ConvexHttpClient;
  try {
    client = await getAuthedConvexClient();
  } catch (error) {
    return creditFailureResponse(error);
  }

  const cost = GENERATION_CREDIT_COSTS[body.type];
  switch (body.type) {
    case "theme":
      return generateAndRespond(client, cost, buildThemeSpec(body));
    case "sentence-theme":
      return generateAndRespond(client, cost, buildSentenceThemeSpec(body));
    case "generate-more-words":
      return generateAndRespond(client, cost, buildGenerateMoreSpec(body));
    case "generate-more-sentence-rounds":
      return generateAndRespond(client, cost, buildGenerateMoreSentenceRoundsSpec(body));
    case "add-sentence-round":
      return generateAndRespond(client, cost, buildAddSentenceRoundSpec(body));
    case "field":
      return generateAndRespond(client, cost, buildFieldSpec(body));
    case "regenerate-for-word":
      return generateAndRespond(client, cost, buildRegenerateForWordSpec(body));
    case "add-word":
      return generateAndRespond(client, cost, buildAddWordSpec(body));
  }
}
