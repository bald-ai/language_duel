import { afterEach, describe, expect, it, vi } from "vitest";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { tbtQuestionTimeout, tbtTap } from "@/convex/tbtDuel";
import { TBT_QUESTION_TIMEOUT_MS } from "@/lib/duelConstants";
import { createAuthCtx, createIndexedQuery, findRowById, patchRow } from "./testUtils/inMemoryDb";
import type { DuelQuestionSnapshot } from "@/lib/answerShuffle";
import { sameLanguageDuel } from "@/tests/testUtils/languageFixtures";

type UserDoc = Pick<Doc<"users">, "_id" | "_creationTime" | "clerkId" | "email" | "name">;
type DuelDoc = Doc<"duels">;

class InMemoryDb {
  public users: UserDoc[] = [];
  public duels: DuelDoc[] = [];

  query(table: "users" | "duels") {
    return createIndexedQuery((table === "users" ? this.users : this.duels) as Array<{ _id: string }>);
  }

  async get(id: string) {
    return findRowById<{ _id: string }>([this.users as never, this.duels as never], id);
  }

  async patch(id: string, value: Record<string, unknown>) {
    patchRow((id.startsWith("user_") ? this.users : this.duels) as Array<{ _id: string }>, id, value);
  }
}

function createCtx(db: InMemoryDb, subject: string | null) {
  return createAuthCtx(db, subject);
}

function userDoc(overrides: Partial<UserDoc>): UserDoc {
  return {
    _id: "user_1" as Id<"users">,
    _creationTime: 1,
    clerkId: "clerk_1",
    email: "user@example.com",
    name: "User",
    ...overrides,
  };
}

function sentenceQuestion(): DuelQuestionSnapshot {
  return {
    kind: "sentence",
    englishPrompt: "I eat bread",
    targetSentence: "Yo como pan",
    tilePool: ["Yo", "como", "pan", "tú"],
    tileMeanings: [null, null, null, null],
  };
}

function tbtDuelDoc(overrides: Partial<DuelDoc> = {}): DuelDoc {
  return {
    _id: "duel_1" as Id<"duels">,
    _creationTime: 1,
    challengerId: "user_1" as Id<"users">,
    opponentId: "user_2" as Id<"users">,
    themeIds: ["theme_1" as Id<"themes">],
    ...sameLanguageDuel({ sessionItems: [
      {
        kind: "sentence",
        englishPrompt: "I eat bread",
        targetSentence: "Yo como pan",
        wordMeanings: ["I", "eat", "bread"],
        freeWordPositions: [],
        distractors: ["tú"],
        themeId: "theme_1" as Id<"themes">,
        themeName: "Sentences",
      },
      {
        kind: "sentence",
        englishPrompt: "You drink water",
        targetSentence: "Tú bebes agua",
        wordMeanings: ["you", "drink", "water"],
        freeWordPositions: [],
        distractors: ["yo"],
        themeId: "theme_1" as Id<"themes">,
        themeName: "Sentences",
      },
    ], duelQuestions: [sentenceQuestion(), sentenceQuestion()] }),
    sourceType: "normal",
    status: "active",
    createdAt: 1,
    currentItemIndex: 0,
    itemOrder: [0, 1],
    challengerAnswered: false,
    opponentAnswered: false,
    challengerScore: 0,
    opponentScore: 0,
    duelDifficultyPreset: "easy",
    duelMode: "tbt",
    questionStartTime: 1,
    hintPoolUsed: [],
    currentQuestionHintFired: false,
    seed: 1,
    tbtTurn: "challenger",
    sentenceProgress: [
      {
        questionIndex: 0,
        role: "challenger",
        placedTileIndices: [0, 1],
        mistakes: 0,
        completed: false,
        finalized: false,
      },
    ],
    ...overrides,
  } as DuelDoc;
}

function seedDb(duel: DuelDoc): InMemoryDb {
  const db = new InMemoryDb();
  db.users.push(
    userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
    userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" })
  );
  db.duels.push(duel);
  return db;
}

const tapHandler = (tbtTap as unknown as {
  _handler: (ctx: unknown, args: { duelId: Id<"duels">; tileIndex: number }) => Promise<void>;
})._handler;

const timeoutHandler = (tbtQuestionTimeout as unknown as {
  _handler: (
    ctx: unknown,
    args: { duelId: Id<"duels">; questionIndex: number }
  ) => Promise<void>;
})._handler;

const duelId = "duel_1" as Id<"duels">;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("tbtDuel mutations", () => {
  it("banks a shared point when a tap completes the sentence before timeout", async () => {
    vi.spyOn(Date, "now").mockReturnValue(10_000);
    const db = seedDb(tbtDuelDoc({ questionStartTime: 10_000 }));

    await tapHandler(createCtx(db, "clerk_1"), { duelId, tileIndex: 2 });

    expect(db.duels[0]).toMatchObject({
      currentItemIndex: 1,
      challengerScore: 1,
      opponentScore: 1,
      tbtTurn: "opponent",
      questionStartTime: 10_000,
    });
  });

  it("times out instead of scoring when a late tap arrives after the window", async () => {
    vi.spyOn(Date, "now").mockReturnValue(100_000);
    const db = seedDb(
      tbtDuelDoc({
        questionStartTime: 100_000 - TBT_QUESTION_TIMEOUT_MS - 1,
      })
    );

    await tapHandler(createCtx(db, "clerk_1"), { duelId, tileIndex: 2 });

    expect(db.duels[0]).toMatchObject({
      currentItemIndex: 1,
      challengerScore: 0,
      opponentScore: 0,
      tbtTurn: "opponent",
      questionStartTime: 100_000,
    });
    expect(db.duels[0].sentenceProgress?.[0].completed).toBe(false);
  });

  it("advances on timeout once the shared window has elapsed", async () => {
    vi.spyOn(Date, "now").mockReturnValue(100_000);
    const db = seedDb(
      tbtDuelDoc({
        questionStartTime: 100_000 - TBT_QUESTION_TIMEOUT_MS,
      })
    );

    await timeoutHandler(createCtx(db, "clerk_2"), { duelId, questionIndex: 0 });

    expect(db.duels[0]).toMatchObject({
      currentItemIndex: 1,
      challengerScore: 0,
      opponentScore: 0,
      tbtTurn: "opponent",
      questionStartTime: 100_000,
    });
  });

  it("rejects active Tag Team duels that are missing the turn pointer", async () => {
    const db = seedDb(tbtDuelDoc({ tbtTurn: undefined }));

    await expect(
      tapHandler(createCtx(db, "clerk_1"), { duelId, tileIndex: 2 })
    ).rejects.toThrow("Tag Team duel is missing the current turn");
  });
});

describe("Tag Team turn and tap boundaries", () => {
  it("rejects a peer tap during the other player's turn without altering the board", async () => {
    vi.spyOn(Date, "now").mockReturnValue(10_000);
    const db = seedDb(tbtDuelDoc({ questionStartTime: 10_000 }));
    const original = structuredClone(db.duels[0]);
    await expect(tapHandler(createCtx(db, "clerk_2"), { duelId, tileIndex: 2 })).rejects.toThrow("not your turn");
    expect(db.duels[0]).toEqual(original);
  });
  it.each([-1, 99, 0])("ignores an invalid or already-placed tile %s without consuming a turn", async tileIndex => {
    vi.spyOn(Date, "now").mockReturnValue(10_000);
    const db = seedDb(tbtDuelDoc({ questionStartTime: 10_000 }));
    const original = structuredClone(db.duels[0]);
    await tapHandler(createCtx(db, "clerk_1"), { duelId, tileIndex });
    expect(db.duels[0]).toEqual(original);
  });
  it("passes the turn on a wrong tile, retaining the board and marking the attempted tile", async () => {
    vi.spyOn(Date, "now").mockReturnValue(10_000);
    const db = seedDb(tbtDuelDoc({ questionStartTime: 10_000 }));
    await tapHandler(createCtx(db, "clerk_1"), { duelId, tileIndex: 3 });
    expect(db.duels[0]).toMatchObject({ tbtTurn: "opponent", tbtLastWrongTiles: { challenger: 3 }, currentItemIndex: 0, questionStartTime: 10_000, challengerScore: 0, opponentScore: 0 });
    expect(db.duels[0].sentenceProgress?.[0]).toMatchObject({ placedTileIndices: [0, 1], mistakes: 1, completed: false });
  });
  it("places a correct non-final tile and clears the old wrong-tile marker", async () => {
    vi.spyOn(Date, "now").mockReturnValue(10_000);
    const duel = tbtDuelDoc({ questionStartTime: 10_000, tbtTurn: "opponent", tbtLastWrongTiles: { challenger: 3 } });
    duel.sentenceProgress![0].placedTileIndices = [];
    const db = seedDb(duel);
    await tapHandler(createCtx(db, "clerk_2"), { duelId, tileIndex: 0 });
    expect(db.duels[0]).toMatchObject({ tbtTurn: "challenger", currentItemIndex: 0, questionStartTime: 10_000, challengerScore: 0, opponentScore: 0 });
    expect(db.duels[0].tbtLastWrongTiles?.challenger).toBeUndefined();
    expect(db.duels[0].sentenceProgress?.[0]).toMatchObject({ placedTileIndices: [0], completed: false });
  });
  it.each(["early", "stale", "completed"])("ignores %s timeout notifications", async reason => {
    vi.spyOn(Date, "now").mockReturnValue(10_000);
    const db = seedDb(tbtDuelDoc({ questionStartTime: 10_000, ...(reason === "completed" ? { status: "completed" as const } : {}) }));
    const original = structuredClone(db.duels[0]);
    await timeoutHandler(createCtx(db, "clerk_1"), { duelId, questionIndex: reason === "stale" ? 1 : 0 });
    expect(db.duels[0]).toEqual(original);
  });
  it("completes the final shared sentence and banks one point for both players", async () => {
    vi.spyOn(Date, "now").mockReturnValue(10_000);
    const duel = tbtDuelDoc({ questionStartTime: 10_000, itemOrder: [0] });
    const db = seedDb(duel);
    await tapHandler(createCtx(db, "clerk_1"), { duelId, tileIndex: 2 });
    expect(db.duels[0]).toMatchObject({ status: "completed", challengerScore: 1, opponentScore: 1 });
  });
});
