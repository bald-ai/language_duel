import { NextResponse } from "next/server";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  buildAddLanguageSentenceRoundsPrompt,
  buildAddLanguageSentenceRoundsUserMessage,
  buildAddLanguageWordsPrompt,
  buildAddLanguageWordsUserMessage,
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
  buildGenerateMoreSentenceRoundsSchema,
  buildSentenceThemeSchema,
  buildThemeSchema,
  createGenerateMoreWordsSchema,
  wordSchema,
  wrongAnswerSchema,
} from "@/lib/generate/schemas";
import { WRONG_ANSWER_COUNT } from "@/lib/generate/constants";
import {
  LLM_ADD_LANGUAGE_SENTENCES_CREDITS,
  LLM_ADD_LANGUAGE_WORDS_CREDITS,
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
import { getLanguageName, type LearningLanguage } from "@/lib/languages";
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
  validateItemsMatchReferences,
} from "@/lib/generate/semanticValidation";
import { normalizeForComparison } from "@/lib/stringUtils";

type OpenAIClient = ReturnType<typeof createOpenAIClient>;

type WordWithChoices = { word: string; answer: string; wrongAnswers: string[] };
type AnswerOnly = { answer: string };
type WrongAnswerOnly = { wrongAnswer: string };
type FieldGeneratedData = WordWithChoices | AnswerOnly | WrongAnswerOnly;
type AnswerAndWrongs = { answer: string; wrongAnswers: string[] };
type ConsumedCreditTransaction = {
  creditTransactionId: Id<"creditTransactions">;
};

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
  validate: (parsed: T) => string[];
  toResponseData: (parsed: T) => unknown;
  retryInstruction: string;
};

async function getCreditClient() {
  return await getAuthedConvexClient();
}

async function consumeLlmCredits(
  client: ConvexHttpClient,
  cost: number
): Promise<ConsumedCreditTransaction> {
  return await client.mutation(api.credits.consumeCredits, {
    creditType: "llm",
    cost,
  });
}

async function consumeCreditsOrReturnFailure(
  client: ConvexHttpClient,
  cost: number
): Promise<ConsumedCreditTransaction | NextResponse> {
  try {
    return await consumeLlmCredits(client, cost);
  } catch (error) {
    return creditFailureResponse(error);
  }
}

async function refundConsumedCredits(
  client: ConvexHttpClient,
  transaction: ConsumedCreditTransaction
) {
  try {
    await client.mutation(api.credits.refundConsumedCredits, {
      creditTransactionId: transaction.creditTransactionId,
    });
  } catch (error) {
    console.error("[Generate API] Failed to refund LLM credits:", error);
  }
}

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
  openai: OpenAIClient,
  convexClient: ConvexHttpClient,
  creditCost: number,
  spec: GenerationSpec<T>
) {
  const creditResult = await consumeCreditsOrReturnFailure(convexClient, creditCost);
  if (creditResult instanceof NextResponse) return creditResult;

  let parsed: T;
  let issues: string[];
  try {
    const generationResult = await runGeneration(openai, spec);
    parsed = generationResult.parsed;
    issues = generationResult.issues;
  } catch (error) {
    await refundConsumedCredits(convexClient, creditResult);
    throw error;
  }

  if (issues.length > 0) {
    await refundConsumedCredits(convexClient, creditResult);
    return validationFailureResponse({
      validationIssues: issues,
      prompt: spec.systemPrompt,
      status: 502,
    });
  }

  return generationSuccessResponse(spec.toResponseData(parsed), spec.systemPrompt);
}

/** Shared spec for the two single-word flows (`add-word`, `regenerate-for-word`). */
function buildWordEntrySpec(params: {
  systemPrompt: string;
  newWord: string;
  wordType: WordType;
  language: LearningLanguage;
  toResponseData: (parsed: AnswerAndWrongs) => unknown;
}): GenerationSpec<AnswerAndWrongs> {
  const { systemPrompt, newWord, wordType, language, toResponseData } = params;
  const wordLabel = `Word "${newWord}"`;
  return {
    systemPrompt,
    userMessage: `Generate the ${getLanguageName(language)} translation and ${WRONG_ANSWER_COUNT} wrong answers for "${newWord}".`,
    schemaName: "answer_and_wrongs",
    schema: answerAndWrongsSchema,
    validate: (parsed) =>
      validateGeneratedWordEntry(
        { word: newWord, answer: parsed.answer, wrongAnswers: parsed.wrongAnswers },
        wordType,
        language,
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
    language,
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
    language,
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
          ...validateGeneratedWordEntry(generatedWord, wordType, language),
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
          wordType,
          language
        );
      }
      return validateGeneratedWrongAnswer(
        currentWord,
        currentAnswer,
        currentWrongAnswers,
        fieldIndex as number,
        (data as WrongAnswerOnly).wrongAnswer,
        wordType,
        language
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
      body.language,
      body.themePrompt
    ),
    userMessage: buildGenerateThemeUserMessage(body.themeName, body.wordCount, body.wordType, body.language),
    history: body.history,
    schemaName: "theme_words",
    schema: buildThemeSchema(body.wordCount),
    validate: (parsed) => validateGeneratedTheme(parsed.words, body.wordType, body.language),
    toResponseData: (parsed) => parsed.words,
    retryInstruction:
      "The previous result is invalid. Regenerate the full theme and fix these issues:",
  };
}

function buildRegenerateForWordSpec(
  body: Extract<GenerateRequest, { type: "regenerate-for-word" }>
): GenerationSpec<AnswerAndWrongs> {
  return buildWordEntrySpec({
    systemPrompt: buildRegenerateForWordPrompt(
      body.themeName,
      body.newWord,
      body.wordType,
      body.language
    ),
    newWord: body.newWord,
    wordType: body.wordType,
    language: body.language,
    toResponseData: (parsed) => parsed,
  });
}

function buildAddWordSpec(
  body: Extract<GenerateRequest, { type: "add-word" }>,
  systemPrompt: string
): GenerationSpec<AnswerAndWrongs> {
  return buildWordEntrySpec({
    systemPrompt,
    newWord: body.newWord,
    wordType: body.wordType,
    language: body.language,
    toResponseData: (parsed) => ({
      word: body.newWord,
      answer: parsed.answer,
      wrongAnswers: parsed.wrongAnswers,
    }),
  });
}

function buildSentenceThemeSpec(
  body: Extract<GenerateRequest, { type: "sentence-theme" }>
): GenerationSpec<{ rounds: SentenceRoundInput[] }> {
  return {
    systemPrompt: buildSentenceThemeSystemPrompt(
      body.themeName,
      body.language,
      body.roundCount,
      body.themePrompt
    ),
    userMessage: buildSentenceThemeUserMessage(body.themeName, body.language, body.roundCount),
    history: body.history,
    schemaName: "sentence_theme_rounds",
    schema: buildSentenceThemeSchema(body.roundCount),
    validate: (parsed) =>
      collectSentenceRoundIssues(parsed.rounds, { requireWordMeanings: true }).map(
        formatSentenceRoundIssue
      ),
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
      body.language,
      body.roundCount,
      body.existingTargetSentences
    ),
    userMessage: buildGenerateMoreSentenceRoundsUserMessage(
      body.themeName,
      body.language,
      body.roundCount
    ),
    schemaName: "more_sentence_rounds",
    schema: buildGenerateMoreSentenceRoundsSchema(body.roundCount),
    validate: (parsed) => {
      const existingRounds = body.existingTargetSentences.map((sentence) => ({
        englishPrompt: "(existing)",
        targetSentence: sentence,
        distractors: ["x", "y", "z"],
      }));
      return [
        ...collectSentenceRoundIssues(parsed.rounds, { requireWordMeanings: true }).map(
          formatSentenceRoundIssue
        ),
        ...validateGeneratedSentenceRoundsAgainstExisting(parsed.rounds, existingRounds),
      ];
    },
    toResponseData: (parsed) => parsed.rounds,
    retryInstruction:
      "The previous result is invalid. Regenerate all sentence rounds and fix these issues:",
  };
}

function buildAddSentenceRoundSpec(
  body: Extract<GenerateRequest, { type: "add-sentence-round" }>
): GenerationSpec<{ rounds: SentenceRoundInput[] }> {
  return {
    systemPrompt: buildAddSentenceRoundPrompt(
      body.themeName,
      body.language,
      body.englishPrompt,
      body.existingTargetSentences
    ),
    userMessage: buildAddSentenceRoundUserMessage(
      body.themeName,
      body.language,
      body.englishPrompt
    ),
    schemaName: "add_sentence_round",
    schema: buildSentenceThemeSchema(1),
    validate: (parsed) => {
      const round = parsed.rounds[0];
      if (!round) return ["Sentence 1: generated sentence round is missing"];

      const generatedRound: SentenceRoundInput = {
        ...round,
        englishPrompt: body.englishPrompt,
        freeWordPositions: [],
      };
      const existingRounds = body.existingTargetSentences.map((sentence) => ({
        englishPrompt: "(existing)",
        targetSentence: sentence,
        distractors: ["x", "y", "z"],
      }));

      return [
        ...collectSentenceRoundIssues([generatedRound], { requireWordMeanings: true }).map(
          formatSentenceRoundIssue
        ),
        ...validateGeneratedSentenceRoundsAgainstExisting([generatedRound], existingRounds),
      ];
    },
    toResponseData: (parsed) => {
      const round = parsed.rounds[0];
      if (!round) return null;
      return {
        ...round,
        englishPrompt: body.englishPrompt,
        freeWordPositions: [],
      };
    },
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
      body.wordType,
      body.language
    ),
    userMessage: buildGenerateMoreWordsUserMessage(body.themeName, body.count, body.wordType, body.language),
    schemaName: "more_words",
    schema: createGenerateMoreWordsSchema(body.count),
    validate: (parsed) => [
      ...validateGeneratedTheme(parsed.words, body.wordType, body.language),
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

function buildAddLanguageWordsSpec(
  body: Extract<GenerateRequest, { type: "add-language-words" }>
): GenerationSpec<{ words: ThemeWordInput[] }> {
  return {
    systemPrompt: buildAddLanguageWordsPrompt(
      body.themeName,
      body.references,
      body.wordType,
      body.language
    ),
    userMessage: buildAddLanguageWordsUserMessage(
      body.themeName,
      body.references.length,
      body.language
    ),
    schemaName: "language_words",
    schema: buildThemeSchema(body.references.length),
    validate: (parsed) => [
      ...validateItemsMatchReferences(
        parsed.words.map((word) => word.word),
        body.references.map((reference) => reference.english),
        "Word"
      ),
      ...validateGeneratedTheme(parsed.words, body.wordType, body.language),
    ],
    toResponseData: (parsed) =>
      parsed.words.map((word, index) => ({ ...word, word: body.references[index].english })),
    retryInstruction:
      "The previous result is invalid. Regenerate all words and fix these issues:",
  };
}

function buildAddLanguageSentenceRoundsSpec(
  body: Extract<GenerateRequest, { type: "add-language-sentence-rounds" }>
): GenerationSpec<{ rounds: SentenceRoundInput[] }> {
  return {
    systemPrompt: buildAddLanguageSentenceRoundsPrompt(
      body.themeName,
      body.references,
      body.language
    ),
    userMessage: buildAddLanguageSentenceRoundsUserMessage(
      body.themeName,
      body.references.length,
      body.language
    ),
    schemaName: "language_sentence_rounds",
    schema: buildSentenceThemeSchema(body.references.length),
    validate: (parsed) => [
      ...validateItemsMatchReferences(
        parsed.rounds.map((round) => round.englishPrompt),
        body.references.map((reference) => reference.english),
        "Sentence"
      ),
      ...collectSentenceRoundIssues(parsed.rounds, { requireWordMeanings: true }).map(
        formatSentenceRoundIssue
      ),
    ],
    toResponseData: (parsed) =>
      parsed.rounds.map((round, index) => ({
        ...round,
        englishPrompt: body.references[index].english,
      })),
    retryInstruction:
      "The previous result is invalid. Regenerate all sentence rounds and fix these issues:",
  };
}

const GENERATION_CREDIT_COSTS: Record<GenerateRequest["type"], number> = {
  theme: LLM_WORD_THEME_CREDITS,
  "sentence-theme": LLM_SENTENCE_THEME_CREDITS,
  "generate-more-words": LLM_GENERATE_MORE_WORDS_CREDITS,
  "generate-more-sentence-rounds": LLM_GENERATE_MORE_SENTENCES_CREDITS,
  "add-sentence-round": LLM_ADD_SENTENCE_CREDITS,
  field: LLM_FIELD_REGEN_CREDITS,
  "regenerate-for-word": LLM_SINGLE_WORD_REGEN_CREDITS,
  "add-word": LLM_ADD_WORD_CREDITS,
  "add-language-words": LLM_ADD_LANGUAGE_WORDS_CREDITS,
  "add-language-sentence-rounds": LLM_ADD_LANGUAGE_SENTENCES_CREDITS,
};

export function getGenerateRequestCreditCost(body: GenerateRequest): number {
  return GENERATION_CREDIT_COSTS[body.type];
}

type SentenceGenerateRequest = Extract<GenerateRequest, {
  type:
    | "sentence-theme"
    | "generate-more-sentence-rounds"
    | "add-sentence-round"
    | "add-language-sentence-rounds"
}>;
type WordGenerateRequest = Exclude<GenerateRequest, SentenceGenerateRequest>;

function isSentenceGenerateRequest(body: GenerateRequest): body is SentenceGenerateRequest {
  return (
    body.type === "sentence-theme" ||
    body.type === "generate-more-sentence-rounds" ||
    body.type === "add-sentence-round" ||
    body.type === "add-language-sentence-rounds"
  );
}

function generateSentenceRequest(
  body: SentenceGenerateRequest, openai: OpenAIClient,
  convexClient: ConvexHttpClient, creditCost: number
) {
  if (body.type === "sentence-theme") {
    return generateAndRespond(openai, convexClient, creditCost, buildSentenceThemeSpec(body));
  }

  if (body.type === "generate-more-sentence-rounds") {
    return generateAndRespond(
      openai,
      convexClient,
      creditCost,
      buildGenerateMoreSentenceRoundsSpec(body)
    );
  }

  if (body.type === "add-language-sentence-rounds") {
    return generateAndRespond(
      openai,
      convexClient,
      creditCost,
      buildAddLanguageSentenceRoundsSpec(body)
    );
  }

  const systemPrompt = buildAddSentenceRoundPrompt(
    body.themeName,
    body.language,
    body.englishPrompt,
    body.existingTargetSentences
  );
  const duplicateEnglishIssues = validateEnglishPromptAgainstExisting(
    body.englishPrompt,
    body.existingEnglishPrompts
  );
  if (duplicateEnglishIssues.length > 0) {
    return validationFailureResponse({
      validationIssues: duplicateEnglishIssues,
      prompt: systemPrompt,
      status: 400,
    });
  }
  return generateAndRespond(openai, convexClient, creditCost, buildAddSentenceRoundSpec(body));

}

function generateWordRequest(
  body: WordGenerateRequest, openai: OpenAIClient,
  convexClient: ConvexHttpClient, creditCost: number
) {
  if (body.type === "theme") {
    return generateAndRespond(openai, convexClient, creditCost, buildThemeSpec(body));
  }

  if (body.type === "field") {
    return generateAndRespond(openai, convexClient, creditCost, buildFieldSpec(body));
  }

  if (body.type === "add-language-words") {
    return generateAndRespond(openai, convexClient, creditCost, buildAddLanguageWordsSpec(body));
  }

  if (body.type === "regenerate-for-word") {
    return generateAndRespond(openai, convexClient, creditCost, buildRegenerateForWordSpec(body));
  }

  if (body.type === "add-word") {
    // add-word does a pre-flight duplicate check before spending a generation.
    const systemPrompt = buildAddWordPrompt(
      body.themeName,
      body.newWord,
      body.existingWords,
      body.wordType,
      body.language
    );
    const duplicateWordIssues = validateGeneratedWordsAgainstExisting(
      [body.newWord],
      body.existingWords,
      "an existing word"
    );
    if (duplicateWordIssues.length > 0) {
      return validationFailureResponse({
        validationIssues: duplicateWordIssues,
        prompt: systemPrompt,
        status: 400,
      });
    }
    return generateAndRespond(openai, convexClient, creditCost, buildAddWordSpec(body, systemPrompt));
  }

  if (body.type === "generate-more-words") {
    return generateAndRespond(openai, convexClient, creditCost, buildGenerateMoreSpec(body));
  }

  return NextResponse.json({ success: false, error: "Invalid request type" }, { status: 400 });
}

export async function handleGenerateRequest(body: GenerateRequest) {
  const creditCost = getGenerateRequestCreditCost(body);
  let convexClient: ConvexHttpClient;
  try {
    convexClient = await getCreditClient();
  } catch (error) {
    return creditFailureResponse(error);
  }

  const openai = createOpenAIClient();

  if (isSentenceGenerateRequest(body)) {
    return generateSentenceRequest(body, openai, convexClient, creditCost);
  }
  return generateWordRequest(body, openai, convexClient, creditCost);
}
