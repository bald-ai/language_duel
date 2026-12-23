import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const {
  authMock,
  getTokenMock,
  queryMock,
  mutationMock,
  responsesCreateMock,
  setAuthMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  getTokenMock: vi.fn(),
  queryMock: vi.fn(),
  mutationMock: vi.fn(),
  responsesCreateMock: vi.fn(),
  setAuthMock: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
}));

vi.mock("convex/browser", () => ({
  ConvexHttpClient: class {
    setAuth = setAuthMock;
    query = queryMock;
    mutation = mutationMock;
  },
}));

vi.mock("openai", () => ({
  default: class OpenAI {
    responses = {
      create: responsesCreateMock,
    };
  },
}));

vi.mock("@/convex/_generated/api", () => ({
  api: {
    users: {
      getCurrentUser: "users.getCurrentUser",
    },
    credits: {
      consumeCredits: "credits.consumeCredits",
      refundConsumedCredits: "credits.refundConsumedCredits",
    },
  },
}));

function createJsonRequest(payload: unknown): NextRequest {
  return new NextRequest("http://localhost/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

const WRONG_ANSWERS_TEMPLATE = [
  "la casa",
  "el gato",
  "la mesa",
  "el libro",
  "la flor",
  "el arbol",
] as const;

function invalidThemeWords(count: number) {
  return Array.from({ length: count }, () => ({
    word: "",
    answer: "el perro",
    wrongAnswers: [...WRONG_ANSWERS_TEMPLATE],
  }));
}

function validThemeWords(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    word: `word${i}`,
    answer: `el ans${i}`,
    wrongAnswers: Array.from({ length: 6 }, (_, j) => `el distractor-${i}-${j}`),
  }));
}

describe("/api/generate theme generation", () => {
  beforeEach(() => {
    vi.resetModules();
    authMock.mockReset();
    getTokenMock.mockReset();
    queryMock.mockReset();
    mutationMock.mockReset();
    responsesCreateMock.mockReset();
    setAuthMock.mockReset();

    process.env.NEXT_PUBLIC_CONVEX_URL = "https://convex.example";
    process.env.OPEN_AI_API_KEY = "test-key";

    getTokenMock.mockResolvedValue("convex-token");
    authMock.mockResolvedValue({
      userId: "user_1",
      getToken: getTokenMock,
    });
    queryMock.mockResolvedValue({ llmCreditsRemaining: 10 });
    mutationMock.mockImplementation((mutationName: string) => {
      if (mutationName === "credits.consumeCredits") {
        return Promise.resolve({ creditTransactionId: "creditTransaction_1" });
      }
      return Promise.resolve(undefined);
    });
  });

  it("retries schema-invalid theme output and fails when the retry is still invalid", async () => {
    const invalidThemePayload = {
      output_text: JSON.stringify({
        words: invalidThemeWords(5),
      }),
    };

    responsesCreateMock
      .mockResolvedValueOnce(invalidThemePayload)
      .mockResolvedValueOnce(invalidThemePayload);

    const { POST } = await import("@/app/api/generate/route");
    const response = await POST(
      createJsonRequest({
        type: "theme",
        language: "es",
        themeName: "Animals",
        wordType: "nouns",
        wordCount: 5,
      })
    );
    const payload = (await response.json()) as {
      success: boolean;
      error: string;
      validationIssues?: string[];
    };

    expect(response.status).toBe(502);
    expect(payload.success).toBe(false);
    expect(payload.error).toContain("Failed to generate valid content");
    expect(Array.isArray(payload.validationIssues)).toBe(true);
    expect(payload.validationIssues!.length).toBeGreaterThan(0);
    expect(responsesCreateMock).toHaveBeenCalledTimes(2);
    expect(mutationMock).toHaveBeenCalledTimes(2);
    expect(mutationMock).toHaveBeenNthCalledWith(1, "credits.consumeCredits", {
      creditType: "llm",
      cost: 10,
    });
    expect(mutationMock).toHaveBeenNthCalledWith(2, "credits.refundConsumedCredits", {
      creditTransactionId: "creditTransaction_1",
    });
  });

  it("consumes credits once when the retry produces a valid theme", async () => {
    const invalidThemePayload = {
      output_text: JSON.stringify({
        words: invalidThemeWords(5),
      }),
    };
    const validThemePayload = {
      output_text: JSON.stringify({
        words: validThemeWords(5),
      }),
    };

    responsesCreateMock
      .mockResolvedValueOnce(invalidThemePayload)
      .mockResolvedValueOnce(validThemePayload);

    const { POST } = await import("@/app/api/generate/route");
    const response = await POST(
      createJsonRequest({
        type: "theme",
        language: "es",
        themeName: "Animals",
        wordType: "nouns",
        wordCount: 5,
      })
    );
    const payload = (await response.json()) as {
      success: boolean;
      data?: unknown;
    };

    expect(response.status).toBe(200);
    expect(payload.success).toBe(true);
    expect(payload.data).toHaveLength(5);
    expect(payload).not.toHaveProperty("prompt");
    expect(mutationMock).toHaveBeenCalledTimes(1);
    expect(responsesCreateMock).toHaveBeenCalledTimes(2);
  });

  describe("adding a language to a theme", () => {
    const references = [
      { english: "water", language: "es", translation: "el agua" },
      { english: "street", language: "es", translation: "la calle" },
    ];
    const frenchWords = [
      {
        word: "Water",
        answer: "l'eau (f)",
        wrongAnswers: ["le feu", "la terre", "l'air", "la mer", "le lac", "la pluie"],
      },
      {
        word: "street",
        answer: "la rue",
        wrongAnswers: ["la route", "le chemin", "la place", "le pont", "la ville", "le rue"],
      },
    ];

    async function addFrench(...outputs: unknown[]) {
      for (const words of outputs) {
        responsesCreateMock.mockResolvedValueOnce({ output_text: JSON.stringify({ words }) });
      }
      const { POST } = await import("@/app/api/generate/route");
      return POST(
        createJsonRequest({
          type: "add-language-words",
          language: "fr",
          themeName: "Town",
          wordType: "nouns",
          references,
        })
      );
    }

    it("returns the same items in the new language, with their English text untouched", async () => {
      const response = await addFrench(frenchWords);
      expect(response.status).toBe(200);
      const { data } = await response.json();
      expect(data).toEqual([{ ...frenchWords[0], word: "water" }, frenchWords[1]]);

      const prompt = JSON.stringify(responsesCreateMock.mock.calls[0]);
      expect(prompt).toContain("(Spanish: el agua)");
      expect(prompt).toContain("French");
    });

    it("retries when the model changes an item or breaks a French rule", async () => {
      const broken = [
        { ...frenchWords[0], answer: "l'eau" },
        { ...frenchWords[1], word: "road" },
      ];
      const response = await addFrench(broken, frenchWords);
      expect(response.status).toBe(200);
      const retry = JSON.stringify(responsesCreateMock.mock.calls[1]);
      expect(retry).toContain("hides the gender");
      expect(retry).toContain("Word 2: must be");
    });

    it("refunds when the model never gets it right", async () => {
      const swapped = [frenchWords[1], frenchWords[0]];
      const response = await addFrench(swapped, swapped);
      expect(response.status).toBe(502);
      expect(mutationMock).toHaveBeenLastCalledWith("credits.refundConsumedCredits", {
        creditTransactionId: "creditTransaction_1",
      });
    });
  });
});
