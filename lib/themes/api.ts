import type { WordEntry } from "@/lib/types";
import { getResponseErrorMessage } from "@/lib/api/errors";
import { withRetry } from "@/lib/userFacingErrors";
import { isRecord } from "@/lib/typeGuards";
import type { GenerateRequest } from "@/lib/generate/requestValidation";
import type { SentenceRoundInput } from "@/lib/themes/sentenceTypes";

type GenerateApiEnvelope = {
  success: boolean;
  data?: unknown;
  error?: string;
  prompt?: string;
};

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isAnswerAndWrongsData(
  value: unknown
): value is { answer: string; wrongAnswers: string[] } {
  if (!isRecord(value)) return false;
  return typeof value.answer === "string" && isStringArray(value.wrongAnswers);
}

// A word entry is an answer-and-wrongs payload that also carries its word.
function isWordEntry(value: unknown): value is WordEntry {
  return isAnswerAndWrongsData(value) && typeof (value as { word?: unknown }).word === "string";
}

function isWordEntryArray(value: unknown): value is WordEntry[] {
  return Array.isArray(value) && value.every((item) => isWordEntry(item));
}

function isGeneratedAnswer(value: unknown): value is { answer: string } {
  return isRecord(value) && typeof value.answer === "string";
}

function isGeneratedWrongAnswer(value: unknown): value is { wrongAnswer: string } {
  return isRecord(value) && typeof value.wrongAnswer === "string";
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "number");
}

function isSentenceRoundInput(value: unknown): value is SentenceRoundInput {
  if (!isRecord(value)) return false;
  if (typeof value.englishPrompt !== "string") return false;
  if (typeof value.spanishSentence !== "string") return false;
  if (!isStringArray(value.wordMeanings)) return false;
  if (value.freeWordPositions !== undefined && !isNumberArray(value.freeWordPositions)) return false;
  return isStringArray(value.distractors);
}

function isSentenceRoundInputArray(value: unknown): value is SentenceRoundInput[] {
  return Array.isArray(value) && value.every(isSentenceRoundInput);
}

function parseGenerateApiEnvelope(payload: unknown): GenerateApiEnvelope | null {
  if (!isRecord(payload)) return null;
  if (typeof payload.success !== "boolean") return null;

  const toText = (value: unknown) => (value === undefined ? undefined : String(value));
  return {
    success: payload.success,
    data: payload.data,
    error: toText(payload.error),
    prompt: toText(payload.prompt),
  };
}

type TypeGuard<T> = (value: unknown) => value is T;

async function callGenerateApi<T>(
  body: GenerateRequest,
  validate: TypeGuard<T>,
  errorPrefix: string
): Promise<{ success: true; data: T; prompt?: string } | { success: false; error: string }> {
  const userMessage = withRetry(errorPrefix);
  let response: Response;
  try {
    response = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { success: false, error: userMessage };
  }

  if (!response.ok) {
    const errorMsg = await getResponseErrorMessage(response, userMessage);
    return { success: false, error: errorMsg };
  }

  let responseBody: unknown;
  try {
    responseBody = await response.json();
  } catch {
    return { success: false, error: userMessage };
  }

  const payload = parseGenerateApiEnvelope(responseBody);
  if (!payload) {
    return { success: false, error: userMessage };
  }

  if (!payload.success) {
    return { success: false, error: payload.error || userMessage };
  }

  if (!validate(payload.data)) {
    return { success: false, error: userMessage };
  }

  return { success: true, data: payload.data, prompt: payload.prompt };
}

type RequestParams<Type extends GenerateRequest["type"]> = Omit<
  Extract<GenerateRequest, { type: Type }>,
  "type"
>;

type GenerateResult<T> = { success: boolean; data?: T; error?: string };

/** Same request, without exposing the debug-only system prompt to the caller. */
async function requestGeneratedData<T>(
  body: GenerateRequest,
  validate: TypeGuard<T>,
  errorPrefix: string
): Promise<GenerateResult<T>> {
  const result = await callGenerateApi(body, validate, errorPrefix);
  return result.success ? { success: true, data: result.data } : result;
}

export function generateTheme(params: RequestParams<"theme">) {
  return requestGeneratedData(
    { type: "theme", ...params, themePrompt: params.themePrompt || undefined },
    isWordEntryArray,
    "Generation failed"
  );
}

export type GenerateFieldParams = RequestParams<"field">;

export type GenerateFieldResult =
  | { success: true; fieldType: "word"; data: WordEntry; prompt?: string }
  | { success: true; fieldType: "answer"; data: { answer: string }; prompt?: string }
  | { success: true; fieldType: "wrong"; data: { wrongAnswer: string }; prompt?: string }
  | { success: false; error: string };

export async function generateField(params: GenerateFieldParams): Promise<GenerateFieldResult> {
  const body: GenerateRequest = { type: "field", ...params };
  if (params.fieldType === "word") {
    const result = await callGenerateApi(body, isWordEntry, "Generation failed");
    return result.success ? { ...result, fieldType: "word" } : result;
  }
  if (params.fieldType === "answer") {
    const result = await callGenerateApi(body, isGeneratedAnswer, "Generation failed");
    return result.success ? { ...result, fieldType: "answer" } : result;
  }
  const result = await callGenerateApi(body, isGeneratedWrongAnswer, "Generation failed");
  return result.success ? { ...result, fieldType: "wrong" } : result;
}

export function regenerateForWord(params: RequestParams<"regenerate-for-word">) {
  return requestGeneratedData(
    { type: "regenerate-for-word", ...params },
    isAnswerAndWrongsData,
    "Regeneration failed"
  );
}

export function addWord(params: RequestParams<"add-word">) {
  return requestGeneratedData(
    { type: "add-word", ...params },
    isWordEntry,
    "Failed to generate word"
  );
}

export function generateMoreWords(params: RequestParams<"generate-more-words">) {
  return requestGeneratedData(
    { type: "generate-more-words", ...params },
    isWordEntryArray,
    "Failed to generate words"
  );
}

export type GenerateSentenceThemeParams = RequestParams<"sentence-theme">;

export function generateSentenceTheme(params: GenerateSentenceThemeParams) {
  return requestGeneratedData(
    { type: "sentence-theme", ...params, themePrompt: params.themePrompt || undefined },
    isSentenceRoundInputArray,
    "Sentence generation failed"
  );
}

export function addSentenceRound(params: RequestParams<"add-sentence-round">) {
  return requestGeneratedData(
    { type: "add-sentence-round", ...params },
    isSentenceRoundInput,
    "Failed to generate sentence"
  );
}

export function generateMoreSentenceRounds(
  params: RequestParams<"generate-more-sentence-rounds">
) {
  return requestGeneratedData(
    { type: "generate-more-sentence-rounds", ...params },
    isSentenceRoundInputArray,
    "Failed to generate sentence rounds"
  );
}
