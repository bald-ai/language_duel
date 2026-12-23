import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import { getDuel } from "@/convex/duels";
import { answerDuel } from "@/convex/gameplay";
import type { ViewerSafeDuel } from "@/convex/helpers/viewerSafeDuel";
import { convertExport, TABLE_CONVERTERS } from "@/scripts/convert-export-to-language-versions";
import { ConvexBackend } from "@/tests/convex/testUtils/convexBackend";

const NOW = 1_797_000_000_000;
const TABLES = Object.keys(TABLE_CONVERTERS);

const word = {
  word: "bread",
  answer: "el pan",
  wrongAnswers: ["el queso", "la leche", "el agua"],
  ttsStorageId: "_storage_pan",
};
const sentence = {
  englishPrompt: "I eat bread.",
  spanishSentence: "Yo como pan.",
  wordMeanings: ["I", "eat", "bread"],
  freeWordPositions: [0],
  distractors: ["bebo", "agua", "tú"],
};
const themeRef = { themeId: "themes_word", themeName: "FOOD" };
const sessionItems = [
  { kind: "word", ...word, ...themeRef },
  { kind: "sentence", ...sentence, themeId: "themes_sentence", themeName: "MEALS" },
];
const wordQuestion = {
  kind: "word",
  options: ["el pan", "el queso", "la leche", "el agua"],
  correctOption: "el pan",
  difficulty: "easy",
  points: 1,
};
const sentenceQuestion = {
  kind: "sentence",
  englishPrompt: sentence.englishPrompt,
  spanishSentence: sentence.spanishSentence,
  tilePool: ["pan.", "bebo", "Yo", "como", "agua", "tú"],
  tileMeanings: ["bread", null, "I", "eat", null, null],
};
const duel = {
  challengerId: "users_alice",
  opponentId: "users_bob",
  themeIds: ["themes_word", "themes_sentence"],
  sessionItems,
  sourceType: "normal",
  status: "active",
  createdAt: NOW,
  currentItemIndex: 0,
  itemOrder: [0, 1],
  duelQuestions: [wordQuestion, sentenceQuestion],
  challengerAnswered: false,
  opponentAnswered: false,
  challengerScore: 0,
  opponentScore: 0,
  duelDifficultyPreset: "easy",
  questionStartTime: NOW,
  hintPoolUsed: [],
  sentenceHintPoolUsed: [],
  currentQuestionHintFired: false,
  seed: 1,
};
const theme = { ownerId: "users_alice", visibility: "private", createdAt: NOW, description: "x" };
const goal = {
  creatorId: "users_alice",
  themes: [{ ...themeRef, creatorCompleted: false }],
  creatorLocked: true,
  miniBossStatus: "unavailable",
  bigBossStatus: "unavailable",
  status: "locked",
  createdAt: NOW,
};
const stored = (_id: string, fields: object) => ({ _id, _creationTime: NOW, ...fields });

/** Every table that changes, the way it was stored when everything was Spanish. */
const SPANISH_ONLY_EXPORT: Record<string, object[]> = {
  themes: [
    stored("themes_word", { ...theme, name: "FOOD", contentType: "word", wordType: "nouns", words: [word] }),
    stored("themes_sentence", { ...theme, name: "MEALS", contentType: "sentence", sentenceRounds: [sentence] }),
  ],
  weeklyGoalThemeSnapshots: [
    stored("weeklyGoalThemeSnapshots_1", {
      weeklyGoalId: "weeklyGoals_shared",
      originalThemeId: "themes_word",
      order: 0,
      name: "FOOD",
      description: "x",
      contentType: "word",
      wordType: "nouns",
      words: [word],
      lockedAt: NOW,
      createdAt: NOW,
    }),
  ],
  challenges: [
    stored("challenges_1", {
      challengerId: "users_alice",
      opponentId: "users_bob",
      themeIds: ["themes_word"],
      sourceType: "normal",
      status: "pending",
      duelDifficultyPreset: "easy",
      duelMode: "pvp",
      createdAt: NOW,
    }),
  ],
  duels: [
    stored("duels_pvp", { ...duel, duelMode: "pvp", eliminatedOptions: ["el queso"] }),
    stored("duels_pve", {
      ...duel,
      duelMode: "pve",
      currentItemIndex: 1,
      currentQuestionEliminatedTileIndices: [1],
      currentQuestionRevealedTiles: [{ position: 0, tileIndices: [2] }],
    }),
    stored("duels_relay", { ...duel, duelMode: "relay", relayHardQuestions: [wordQuestion, sentenceQuestion] }),
    stored("duels_tbt", { ...duel, duelMode: "tbt", tbtTurn: "challenger", tbtLastWrongTileIndex: 4 }),
  ],
  soloPracticeSessions: [
    stored("soloPracticeSessions_1", {
      userId: "users_alice",
      themeIds: ["themes_word"],
      weeklyGoalId: "weeklyGoals_solo",
      sessionItems,
      sourceType: "boss",
      status: "learning",
      createdAt: NOW,
    }),
  ],
  weeklyGoals: [
    stored("weeklyGoals_solo", { ...goal, mode: "solo" }),
    stored("weeklyGoals_shared", { ...goal, mode: "shared", partnerId: "users_bob", partnerLocked: true }),
  ],
  notifications: [
    stored("notifications_invite", {
      type: "challenge_invite",
      fromUserId: "users_alice",
      toUserId: "users_bob",
      status: "pending",
      createdAt: NOW,
      payload: {
        challengeId: "challenges_1",
        themeName: "FOOD",
        duelDifficultyPreset: "easy",
        duelMode: "pvp",
      },
    }),
    stored("notifications_friend", {
      type: "friend_request",
      fromUserId: "users_alice",
      toUserId: "users_bob",
      status: "pending",
      createdAt: NOW,
      payload: { friendRequestId: "friendRequests_1" },
    }),
  ],
};

let workDir: string;
beforeEach(() => {
  workDir = mkdtempSync(join(tmpdir(), "convert-export-"));
});
afterEach(() => {
  rmSync(workDir, { recursive: true });
});

function writeExport(tables: Record<string, object[]>): { exportDir: string; outputDir: string } {
  const exportDir = join(workDir, "export");
  for (const [table, rows] of Object.entries(tables)) {
    mkdirSync(join(exportDir, table), { recursive: true });
    writeFileSync(
      join(exportDir, table, "documents.jsonl"),
      rows.map((row) => JSON.stringify(row)).join("\n")
    );
  }
  return { exportDir, outputDir: join(workDir, "converted") };
}

/** Convert the export and load the result into a backend that enforces the schema. */
function importConverted(tables = SPANISH_ONLY_EXPORT): ConvexBackend {
  const { exportDir, outputDir } = writeExport(tables);
  convertExport(exportDir, outputDir);
  const backend = new ConvexBackend();
  for (const file of readdirSync(outputDir)) {
    const rows = readFileSync(join(outputDir, file), "utf8").trim().split("\n");
    backend.importRows(
      file.replace(".jsonl", "") as "themes",
      rows.map((row) => JSON.parse(row) as Record<string, unknown>)
    );
  }
  backend.importRows(
    "users",
    ["alice", "bob"].map((name) => stored(`users_${name}`, {
      clerkId: `clerk_${name}`,
      email: `${name}@example.test`,
      nickname: name,
      llmCreditsRemaining: 100,
      ttsGenerationsRemaining: 100,
      creditsMonth: "2026-12",
    }))
  );
  return backend;
}

describe("converting an export from before learning languages", () => {
  it("writes every changed table in a shape the schema accepts, ids included", () => {
    const backend = importConverted();
    for (const table of TABLES) {
      expect(backend.all(table as "themes").map(({ _id }) => _id)).toEqual(
        SPANISH_ONLY_EXPORT[table].map((row) => (row as { _id: string })._id)
      );
    }
  });

  it("makes everything that existed the Spanish version, recordings included", () => {
    const backend = importConverted();
    const { word: english, ...spanish } = word;
    expect(backend.get("themes_word" as Id<"themes">)).toMatchObject({
      words: [{ word: english, versions: { es: spanish } }],
    });
    expect(backend.get("themes_sentence" as Id<"themes">)).toMatchObject({
      sentenceRounds: [
        { englishPrompt: "I eat bread.", versions: { es: { targetSentence: "Yo como pan." } } },
      ],
    });
    expect(backend.get("weeklyGoals_solo" as Id<"weeklyGoals">)).not.toHaveProperty("partnerLanguage");
    expect(backend.get("weeklyGoals_shared" as Id<"weeklyGoals">)).toMatchObject({
      creatorLanguage: "es",
      partnerLanguage: "es",
    });
  });

  it("keeps hint and Tag Team state of duels in progress", () => {
    const backend = importConverted();
    const get = (mode: string) => backend.get(`duels_${mode}` as Id<"duels">);
    expect(get("pvp").currentQuestionHintEffects).toEqual({ es: { eliminatedOptions: ["el queso"] } });
    expect(get("pve").currentQuestionHintEffects).toEqual({
      es: { eliminatedTileIndices: [1], revealedTiles: [{ position: 0, tileIndices: [2] }] },
    });
    expect(get("relay").decks.es!.relayHardQuestions).toHaveLength(2);
    expect(get("relay").currentQuestionHintEffects).toBeUndefined();
    expect(get("tbt").tbtLastWrongTiles).toEqual({ challenger: 4 });
  });

  it("lowercases stored tiles, so the first word does not stand out", () => {
    const question = importConverted().get("duels_pve" as Id<"duels">).decks.es!.duelQuestions[1];
    expect(question).toMatchObject({ tilePool: ["pan.", "bebo", "yo", "como", "agua", "tú"] });
  });

  it("stores the options of a duel in progress without the note of an irregular verb", async () => {
    const question = {
      ...wordQuestion,
      options: ["ir (Irr)", "venir (Irr)", "andar"],
      correctOption: "ir (Irr)",
    };
    const backend = importConverted({
      ...SPANISH_ONLY_EXPORT,
      duels: [
        stored("duels_verb", {
          ...duel,
          duelMode: "pvp",
          duelQuestions: [question, sentenceQuestion],
          eliminatedOptions: ["venir (Irr)"],
          challengerAnswered: true,
          challengerLastAnswer: "ir (Irr)",
        }),
      ],
    });
    expect(backend.get("duels_verb" as Id<"duels">)).toMatchObject({
      decks: { es: { duelQuestions: [{ options: ["ir", "venir", "andar"], correctOption: "ir" }, {}] } },
      currentQuestionHintEffects: { es: { eliminatedOptions: ["venir"] } },
      challengerLastAnswer: "ir",
    });
  });

  it("lets a duel in progress be played on", async () => {
    const backend = importConverted();
    const duelId = "duels_pvp" as Id<"duels">;
    for (const user of ["users_alice", "users_bob"] as Id<"users">[]) {
      await backend.run(answerDuel, user, { duelId, selectedAnswer: "el pan", questionIndex: 0 });
    }
    const view = await backend.run<object, { duel: ViewerSafeDuel }>(
      getDuel,
      "users_bob" as Id<"users">,
      { duelId }
    );
    expect(view.duel).toMatchObject({ currentItemIndex: 1, viewerLanguage: "es", partnerAnswers: null });
    expect(view.duel.opponentScore).toBeGreaterThan(0);
  });
});

describe("refusing input it cannot convert", () => {
  it("does not convert twice, and leaves nothing behind", () => {
    const { exportDir, outputDir } = writeExport(SPANISH_ONLY_EXPORT);
    convertExport(exportDir, outputDir);
    const convertedThemes = readFileSync(join(outputDir, "themes.jsonl"), "utf8");
    writeFileSync(join(exportDir, "themes", "documents.jsonl"), convertedThemes);

    const secondOutput = join(workDir, "second");
    expect(() => convertExport(exportDir, secondOutput)).toThrow('"bread" is already converted');
    expect(readdirSync(workDir)).not.toContain("second");
  });

  it("needs a complete export and an empty output folder", () => {
    const { duels: _duels, ...withoutDuels } = SPANISH_ONLY_EXPORT;
    const { exportDir, outputDir } = writeExport(withoutDuels);
    expect(() => convertExport(exportDir, outputDir)).toThrow(/duels.*is missing/);
    expect(() => convertExport(exportDir, exportDir)).toThrow("is not empty");
  });
});
