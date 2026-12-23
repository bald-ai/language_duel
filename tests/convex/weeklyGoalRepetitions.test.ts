import { afterEach, describe, expect, it, vi } from "vitest";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  completeRepetitionDuel,
  completeRepetitionSoloPractice,
  createRepetitionChallenge,
  recordRepetitionSoloMastery,
  startRepetitionSoloPractice,
} from "@/convex/weeklyGoalRepetitions";
import {
  createAuthCtx,
  createIndexedQuery,
  findRowById,
  insertRow,
  patchRow,
} from "./testUtils/inMemoryDb";
import { SPANISH_PLAYERS, sameLanguageDuel, themeSentence, themeWord } from "@/tests/testUtils/languageFixtures";

const DAY_MS = 24 * 60 * 60 * 1000;
const READY_NOW = 1_000 + 3 * DAY_MS;

type UserDoc = Pick<
  Doc<"users">,
  "_id" | "_creationTime" | "clerkId" | "email" | "nickname"
>;

type GoalDoc = Pick<
  Doc<"weeklyGoals">,
  | "_id"
  | "_creationTime"
  | "creatorId"
  | "creatorLanguage"
  | "partnerLanguage"
  | "partnerId"
  | "themes"
  | "creatorLocked"
  | "partnerLocked"
  | "miniBossStatus"
  | "bigBossStatus"
  | "status"
  | "completedAt"
  | "createdAt"
>;

type RepetitionDoc = Pick<
  Doc<"weeklyGoalRepetitions">,
  "_id" | "_creationTime" | "weeklyGoalId" | "userId" | "completedSteps" | "createdAt" | "updatedAt"
>;

type ChallengeDoc = Partial<Doc<"challenges">> &
  Pick<
    Doc<"challenges">,
    | "_id"
    | "_creationTime"
    | "challengerId"
    | "opponentId"
    | "themeIds"
    | "sourceType"
    | "weeklyGoalId"
    | "spacedRepetitionStep"
    | "status"
    | "createdAt"
  >;

type DuelDoc = Partial<Doc<"duels">> &
  Pick<
    Doc<"duels">,
    | "_id"
    | "_creationTime"
    | "challengerId"
    | "opponentId"
    | "themeIds"
    | "languages"
    | "decks"
    | "sourceType"
    | "weeklyGoalId"
    | "spacedRepetitionStep"
    | "livesRemaining"
    | "status"
    | "currentItemIndex"
    | "challengerAnswered"
    | "opponentAnswered"
    | "challengerScore"
    | "opponentScore"
    | "createdAt"
    | "seed"
  >;

type SoloPracticeSessionDoc = Partial<Doc<"soloPracticeSessions">> &
  Pick<
    Doc<"soloPracticeSessions">,
    | "_id"
    | "_creationTime"
    | "userId"
    | "themeIds"
    | "language"
    | "sessionItems"
    | "sourceType"
    | "weeklyGoalId"
    | "spacedRepetitionStep"
    | "status"
    | "createdAt"
  >;

type NotificationDoc = Partial<Doc<"notifications">> &
  Pick<
    Doc<"notifications">,
    "_id" | "_creationTime" | "type" | "fromUserId" | "toUserId" | "status" | "createdAt"
  >;

type WordSnapshotDoc = Pick<
  Extract<Doc<"weeklyGoalThemeSnapshots">, { contentType: "word" }>,
  | "_id"
  | "_creationTime"
  | "weeklyGoalId"
  | "originalThemeId"
  | "order"
  | "name"
  | "description"
  | "contentType"
  | "words"
  | "lockedAt"
  | "createdAt"
>;
type SentenceSnapshotDoc = Pick<
  Extract<Doc<"weeklyGoalThemeSnapshots">, { contentType: "sentence" }>,
  | "_id"
  | "_creationTime"
  | "weeklyGoalId"
  | "originalThemeId"
  | "order"
  | "name"
  | "description"
  | "contentType"
  | "sentenceRounds"
  | "lockedAt"
  | "createdAt"
>;
type SnapshotDoc = WordSnapshotDoc | SentenceSnapshotDoc;

type Row =
  | UserDoc
  | GoalDoc
  | RepetitionDoc
  | ChallengeDoc
  | DuelDoc
  | SoloPracticeSessionDoc
  | NotificationDoc
  | SnapshotDoc;
type TableRows = Array<Row>;

class InMemoryDb {
  public users: UserDoc[] = [];
  public weeklyGoals: GoalDoc[] = [];
  public weeklyGoalRepetitions: RepetitionDoc[] = [];
  public challenges: ChallengeDoc[] = [];
  public duels: DuelDoc[] = [];
  public soloPracticeSessions: SoloPracticeSessionDoc[] = [];
  public notifications: NotificationDoc[] = [];
  public weeklyGoalThemeSnapshots: SnapshotDoc[] = [];

  private counters = {
    challenges: 10,
    soloPracticeSessions: 10,
    notifications: 10,
  };

  query(
    table:
      | "users"
      | "weeklyGoals"
      | "weeklyGoalRepetitions"
      | "challenges"
      | "duels"
      | "soloPracticeSessions"
      | "notifications"
      | "weeklyGoalThemeSnapshots"
  ) {
    return createIndexedQuery([...this.getTable(table)] as TableRows);
  }

  async get(id: string): Promise<Row | null> {
    return findRowById<Row>(
      [
        this.users,
        this.weeklyGoals,
        this.weeklyGoalRepetitions,
        this.challenges,
        this.duels,
        this.soloPracticeSessions,
        this.notifications,
        this.weeklyGoalThemeSnapshots,
      ],
      id
    );
  }

  async patch(id: string, value: Record<string, unknown>): Promise<void> {
    patchRow<Row>(this.getTable(this.findTableForId(id)) as TableRows, id, value);
  }

  async insert(
    table: "challenges" | "soloPracticeSessions" | "notifications",
    value: Record<string, unknown>
  ) {
    if (table === "challenges") {
      const inserted = insertRow<ChallengeDoc>(
        this.challenges,
        "challenge",
        this.counters.challenges,
        value
      );
      this.counters.challenges = inserted.nextCounter;
      return inserted.id as Id<"challenges">;
    }
    if (table === "soloPracticeSessions") {
      const inserted = insertRow<SoloPracticeSessionDoc>(
        this.soloPracticeSessions,
        "solo_practice",
        this.counters.soloPracticeSessions,
        value
      );
      this.counters.soloPracticeSessions = inserted.nextCounter;
      return inserted.id as Id<"soloPracticeSessions">;
    }
    const inserted = insertRow<NotificationDoc>(
      this.notifications,
      "notification",
      this.counters.notifications,
      value
    );
    this.counters.notifications = inserted.nextCounter;
    return inserted.id as Id<"notifications">;
  }

  private getTable(
    table:
      | "users"
      | "weeklyGoals"
      | "weeklyGoalRepetitions"
      | "challenges"
      | "duels"
      | "soloPracticeSessions"
      | "notifications"
      | "weeklyGoalThemeSnapshots"
  ) {
    switch (table) {
      case "users":
        return this.users;
      case "weeklyGoals":
        return this.weeklyGoals;
      case "weeklyGoalRepetitions":
        return this.weeklyGoalRepetitions;
      case "challenges":
        return this.challenges;
      case "duels":
        return this.duels;
      case "soloPracticeSessions":
        return this.soloPracticeSessions;
      case "notifications":
        return this.notifications;
      case "weeklyGoalThemeSnapshots":
        return this.weeklyGoalThemeSnapshots;
    }
  }

  private findTableForId(
    id: string
  ):
    | "users"
    | "weeklyGoals"
    | "weeklyGoalRepetitions"
    | "challenges"
    | "duels"
    | "soloPracticeSessions"
    | "notifications"
    | "weeklyGoalThemeSnapshots" {
    if (id.startsWith("user_")) return "users";
    if (id.startsWith("goal_")) return "weeklyGoals";
    if (id.startsWith("repetition_")) return "weeklyGoalRepetitions";
    if (id.startsWith("challenge_")) return "challenges";
    if (id.startsWith("duel_")) return "duels";
    if (id.startsWith("solo_practice_")) return "soloPracticeSessions";
    if (id.startsWith("notification_")) return "notifications";
    if (id.startsWith("snapshot_")) return "weeklyGoalThemeSnapshots";
    throw new Error(`Unsupported id: ${id}`);
  }
}

function createCtx(db: InMemoryDb, identitySubject: string | null, schedulerRunAfter = vi.fn()) {
  return createAuthCtx(db, identitySubject, {
    scheduler: {
      runAfter: schedulerRunAfter,
    },
  });
}

function userDoc(overrides: Partial<UserDoc> = {}): UserDoc {
  return {
    _id: "user_1" as Id<"users">,
    _creationTime: 1,
    clerkId: "clerk_1",
    email: "user@example.com",
    nickname: "User",
    ...overrides,
  };
}

function completedGoal(overrides: Partial<GoalDoc> = {}): GoalDoc {
  return {
    _id: "goal_1" as Id<"weeklyGoals">,
    _creationTime: 1,
    creatorId: "user_1" as Id<"users">,
    creatorLanguage: "es",
    partnerLanguage: "es",
    partnerId: "user_2" as Id<"users">,
    themes: [
      {
        themeId: "theme_1" as Id<"themes">,
        themeName: "Animals",
        creatorCompleted: true,
        partnerCompleted: true,
      },
    ],
    creatorLocked: true,
    partnerLocked: true,
    miniBossStatus: "defeated",
    bigBossStatus: "defeated",
    status: "completed",
    completedAt: 1_000,
    createdAt: 1,
    ...overrides,
  };
}

function repetitionDoc(overrides: Partial<RepetitionDoc> = {}): RepetitionDoc {
  return {
    _id: "repetition_1" as Id<"weeklyGoalRepetitions">,
    _creationTime: 1,
    weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
    userId: "user_1" as Id<"users">,
    completedSteps: [],
    createdAt: 1_000,
    updatedAt: 1_000,
    ...overrides,
  };
}

function snapshotDoc(overrides: Partial<WordSnapshotDoc> = {}): WordSnapshotDoc {
  return {
    _id: "snapshot_1" as Id<"weeklyGoalThemeSnapshots">,
    _creationTime: 1,
    weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
    originalThemeId: "theme_1" as Id<"themes">,
    order: 0,
    name: "Animals",
    description: "Words about animals",
    contentType: "word",
    words: [
      themeWord({ word: "cat", answer: "gato", wrongAnswers: ["perro", "pez", "pajaro"] }),
      themeWord({ word: "dog", answer: "perro", wrongAnswers: ["gato", "pez", "pajaro"] }),
    ],
    lockedAt: 1,
    createdAt: 1,
    ...overrides,
  };
}

function sentenceSnapshotDoc(
  overrides: Partial<SentenceSnapshotDoc> = {}
): SentenceSnapshotDoc {
  return {
    _id: "snapshot_1" as Id<"weeklyGoalThemeSnapshots">,
    _creationTime: 1,
    weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
    originalThemeId: "theme_1" as Id<"themes">,
    order: 0,
    name: "Sentences",
    description: "Sentence practice",
    contentType: "sentence",
    sentenceRounds: [
      themeSentence({
        englishPrompt: "I eat",
        targetSentence: "Yo como",
        wordMeanings: ["I", "eat"],
        freeWordPositions: [],
        distractors: ["bebo", "leo", "duermo"],
      }),
    ],
    lockedAt: 1,
    createdAt: 1,
    ...overrides,
  };
}

function soloPracticeSessionDoc(overrides: Partial<SoloPracticeSessionDoc> = {}): SoloPracticeSessionDoc {
  return {
    _id: "solo_practice_1" as Id<"soloPracticeSessions">,
    _creationTime: 1,
    language: "es",
    userId: "user_1" as Id<"users">,
    themeIds: ["theme_1" as Id<"themes">],
    sessionItems: [
      {
        kind: "word" as const, word: "cat",
        answer: "gato",
        wrongAnswers: ["perro", "pez", "pajaro"],
        themeId: "theme_1" as Id<"themes">,
        themeName: "Animals",
      },
    ],
    sourceType: "spaced_repetition",
    weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
    spacedRepetitionStep: 1,
    status: "practicing",
    createdAt: 1,
    ...overrides,
  };
}

function sentenceSoloPracticeSessionDoc(
  overrides: Partial<SoloPracticeSessionDoc> = {}
): SoloPracticeSessionDoc {
  return soloPracticeSessionDoc({ language: "es", 
    themeIds: ["theme_1" as Id<"themes">],
    sessionItems: [
      {
        kind: "sentence",
        englishPrompt: "I eat",
        targetSentence: "Yo como",
        wordMeanings: ["I", "eat"],
        freeWordPositions: [],
        distractors: ["bebo", "leo", "duermo"],
        themeId: "theme_1" as Id<"themes">,
        themeName: "Sentences",
      },
    ],
    ...overrides,
  });
}

function duelDoc(overrides: Partial<DuelDoc> = {}): DuelDoc {
  return {
    _id: "duel_1" as Id<"duels">,
    _creationTime: 1,
    challengerId: "user_1" as Id<"users">,
    opponentId: "user_2" as Id<"users">,
    themeIds: ["theme_1" as Id<"themes">],
    ...sameLanguageDuel({ sessionItems: [
      {
        kind: "word" as const, word: "cat",
        answer: "gato",
        wrongAnswers: ["perro", "pez", "pajaro"],
        themeId: "theme_1" as Id<"themes">,
        themeName: "Animals",
      },
    ] }),
    sourceType: "spaced_repetition",
    duelMode: "pvp",
    weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
    spacedRepetitionStep: 1,
    livesRemaining: 1,
    status: "completed",
    currentItemIndex: 1,
    challengerAnswered: false,
    opponentAnswered: false,
    challengerScore: 1,
    opponentScore: 1,
    createdAt: 1,
    hintPoolUsed: [],
    sentenceHintPoolUsed: [],
    currentQuestionHintFired: false,
    seed: 123,
    ...overrides,
  };
}

function seedCompletedGoal(db: InMemoryDb) {
  db.users.push(
    userDoc({ nickname: "Learner", _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
    userDoc({ nickname: "Learner", _id: "user_2" as Id<"users">, clerkId: "clerk_2" })
  );
  db.weeklyGoals.push(completedGoal());
  db.weeklyGoalRepetitions.push(repetitionDoc());
  db.weeklyGoalThemeSnapshots.push(snapshotDoc());
}

function seedCompletedSentenceGoal(db: InMemoryDb) {
  db.users.push(
    userDoc({ nickname: "Learner", _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
    userDoc({ nickname: "Learner", _id: "user_2" as Id<"users">, clerkId: "clerk_2" })
  );
  db.weeklyGoals.push(completedGoal({
    themes: [
      {
        themeId: "theme_1" as Id<"themes">,
        themeName: "Sentences",
        creatorCompleted: true,
        partnerCompleted: true,
      },
    ],
  }));
  db.weeklyGoalRepetitions.push(repetitionDoc());
  db.weeklyGoalThemeSnapshots.push(sentenceSnapshotDoc());
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("weekly goal spaced repetition", () => {
  it("createRepetitionChallenge creates a challenge invite, not a duel", async () => {
    vi.spyOn(Date, "now").mockReturnValue(READY_NOW);
    const schedulerRunAfter = vi.fn();
    const db = new InMemoryDb();
    seedCompletedGoal(db);

    const handler = (createRepetitionChallenge as unknown as {
      _handler: (
        ctx: unknown,
        args: { weeklyGoalId: Id<"weeklyGoals">; duelMode: "pvp" | "pve" }
      ) => Promise<Id<"challenges">>;
    })._handler;

    const challengeId = await handler(createCtx(db, "clerk_1", schedulerRunAfter), {
      weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
      duelMode: "pve",
    });

    expect(challengeId).toBe("challenge_10");
    expect(db.challenges[0]).toMatchObject({
      sourceType: "spaced_repetition",
      weeklyGoalId: "goal_1",
      spacedRepetitionStep: 1,
      status: "pending",
      duelMode: "pve",
      challengerId: "user_1",
      opponentId: "user_2",
      themeIds: ["theme_1"],
    });
    expect("sessionItems" in db.challenges[0]).toBe(false);
    expect(db.duels).toHaveLength(0);
    expect(db.notifications[0]).toMatchObject({
      type: "challenge_invite",
      payload: { duelDifficultyPreset: "easy",
        challengeId: "challenge_10",
        themeName: "Spaced Repetition 1/6: Animals",
        duelMode: "pve",
      },
    });
    expect(schedulerRunAfter).toHaveBeenCalledOnce();
  });

  it("createRepetitionChallenge accepts sentence snapshot items", async () => {
    vi.spyOn(Date, "now").mockReturnValue(READY_NOW);
    const db = new InMemoryDb();
    seedCompletedSentenceGoal(db);

    const handler = (createRepetitionChallenge as unknown as {
      _handler: (
        ctx: unknown,
        args: { weeklyGoalId: Id<"weeklyGoals">; duelMode: "pvp" | "pve" }
      ) => Promise<Id<"challenges">>;
    })._handler;

    const challengeId = await handler(createCtx(db, "clerk_1"), {
      weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
      duelMode: "pvp",
    });

    expect(challengeId).toBe("challenge_10");
    expect(db.challenges[0]).toMatchObject({
      sourceType: "spaced_repetition",
      weeklyGoalId: "goal_1",
      spacedRepetitionStep: 1,
      status: "pending",
      themeIds: ["theme_1"],
    });
    expect(db.notifications[0]).toMatchObject({
      payload: {
        themeName: "Spaced Repetition 1/6: Sentences",
      },
    });
  });

  it("createRepetitionChallenge rejects relay mode", async () => {
    vi.spyOn(Date, "now").mockReturnValue(READY_NOW);
    const db = new InMemoryDb();
    seedCompletedGoal(db);

    const handler = (createRepetitionChallenge as unknown as {
      _handler: (
        ctx: unknown,
        args: { weeklyGoalId: Id<"weeklyGoals">; duelMode: "pvp" | "pve" | "relay" }
      ) => Promise<Id<"challenges">>;
    })._handler;

    await expect(
      handler(createCtx(db, "clerk_1"), {
        weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
        duelMode: "relay",
      })
    ).rejects.toThrow("Relay is not available for spaced repetition duels");
  });

  it("createRepetitionChallenge rejects Tag Team mode", async () => {
    vi.spyOn(Date, "now").mockReturnValue(READY_NOW);
    const db = new InMemoryDb();
    seedCompletedGoal(db);

    const handler = (createRepetitionChallenge as unknown as {
      _handler: (
        ctx: unknown,
        args: { weeklyGoalId: Id<"weeklyGoals">; duelMode: "pvp" | "pve" | "relay" | "tbt" }
      ) => Promise<Id<"challenges">>;
    })._handler;

    await expect(
      handler(createCtx(db, "clerk_1"), {
        weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
        duelMode: "tbt",
      })
    ).rejects.toThrow("Tag Team is not available for spaced repetition duels");
  });

  it("createRepetitionChallenge ignores accepted invite history when no duel is active", async () => {
    vi.spyOn(Date, "now").mockReturnValue(READY_NOW);
    const db = new InMemoryDb();
    seedCompletedGoal(db);
    db.challenges.push({ languages: SPANISH_PLAYERS, 
      _id: "challenge_existing" as Id<"challenges">,
      _creationTime: 1,
      challengerId: "user_1" as Id<"users">,
      opponentId: "user_2" as Id<"users">,
      themeIds: ["theme_1" as Id<"themes">],
      sourceType: "spaced_repetition",
      duelMode: "pvp",
      weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
      spacedRepetitionStep: 1,
      status: "accepted",
      createdAt: 1,
    });
    db.duels.push(duelDoc({ _id: "duel_existing" as Id<"duels">, status: "completed" }));

    const handler = (createRepetitionChallenge as unknown as {
      _handler: (
        ctx: unknown,
        args: { weeklyGoalId: Id<"weeklyGoals">; duelMode: "pvp" | "pve" }
      ) => Promise<Id<"challenges">>;
    })._handler;

    const challengeId = await handler(createCtx(db, "clerk_1"), {
      weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
      duelMode: "pvp",
    });

    expect(challengeId).toBe("challenge_10");
  });

  it("createRepetitionChallenge fails when partner user no longer exists", async () => {
    vi.spyOn(Date, "now").mockReturnValue(READY_NOW);
    const db = new InMemoryDb();
    seedCompletedGoal(db);
    db.users = db.users.filter((user) => user._id !== ("user_2" as Id<"users">));

    const handler = (createRepetitionChallenge as unknown as {
      _handler: (
        ctx: unknown,
        args: { weeklyGoalId: Id<"weeklyGoals">; duelMode: "pvp" | "pve" }
      ) => Promise<Id<"challenges">>;
    })._handler;

    await expect(handler(createCtx(db, "clerk_1"), {
      weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
      duelMode: "pvp",
    })).rejects.toThrow("This partner is no longer available. You can still practice solo.");
  });

  it("startRepetitionSoloPractice creates a persisted solo-practice session", async () => {
    vi.spyOn(Date, "now").mockReturnValue(READY_NOW);
    const db = new InMemoryDb();
    seedCompletedGoal(db);

    const handler = (startRepetitionSoloPractice as unknown as {
      _handler: (
        ctx: unknown,
        args: { weeklyGoalId: Id<"weeklyGoals"> }
      ) => Promise<Id<"soloPracticeSessions">>;
    })._handler;

    const sessionId = await handler(createCtx(db, "clerk_1"), {
      weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
    });

    expect(sessionId).toBe("solo_practice_10");
    expect(db.soloPracticeSessions[0]).toMatchObject({
      userId: "user_1",
      sourceType: "spaced_repetition",
      weeklyGoalId: "goal_1",
      spacedRepetitionStep: 1,
      status: "learning",
      themeIds: ["theme_1"],
      createdAt: READY_NOW,
    });
    expect(db.soloPracticeSessions[0].sessionItems).toHaveLength(2);
    expect(db.challenges).toHaveLength(0);
  });

  it("startRepetitionSoloPractice creates a persisted solo session for sentence snapshot items", async () => {
    vi.spyOn(Date, "now").mockReturnValue(READY_NOW);
    const db = new InMemoryDb();
    seedCompletedSentenceGoal(db);

    const handler = (startRepetitionSoloPractice as unknown as {
      _handler: (
        ctx: unknown,
        args: { weeklyGoalId: Id<"weeklyGoals"> }
      ) => Promise<Id<"soloPracticeSessions">>;
    })._handler;

    const sessionId = await handler(createCtx(db, "clerk_1"), {
      weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
    });

    expect(sessionId).toBe("solo_practice_10");
    expect(db.soloPracticeSessions[0]).toMatchObject({
      sourceType: "spaced_repetition",
      weeklyGoalId: "goal_1",
      spacedRepetitionStep: 1,
      status: "learning",
      themeIds: ["theme_1"],
    });
    expect(db.soloPracticeSessions[0].sessionItems).toMatchObject([
      {
        kind: "sentence",
        englishPrompt: "I eat",
        targetSentence: "Yo como",
        themeName: "Sentences",
      },
    ]);
  });

  it("startRepetitionSoloPractice still works when partner user no longer exists", async () => {
    vi.spyOn(Date, "now").mockReturnValue(READY_NOW);
    const db = new InMemoryDb();
    seedCompletedGoal(db);
    db.users = db.users.filter((user) => user._id !== ("user_2" as Id<"users">));

    const handler = (startRepetitionSoloPractice as unknown as {
      _handler: (
        ctx: unknown,
        args: { weeklyGoalId: Id<"weeklyGoals"> }
      ) => Promise<Id<"soloPracticeSessions">>;
    })._handler;

    const sessionId = await handler(createCtx(db, "clerk_1"), {
      weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
    });

    expect(sessionId).toBe("solo_practice_10");
    expect(db.soloPracticeSessions[0]).toMatchObject({
      userId: "user_1",
      sourceType: "spaced_repetition",
      weeklyGoalId: "goal_1",
      spacedRepetitionStep: 1,
      status: "learning",
    });
  });

  it("completeRepetitionSoloPractice advances the record and completes the solo session", async () => {
    vi.spyOn(Date, "now").mockReturnValue(READY_NOW);
    const db = new InMemoryDb();
    seedCompletedGoal(db);
    db.soloPracticeSessions.push(soloPracticeSessionDoc({ masteredItemIndices: [0] }));

    const handler = (completeRepetitionSoloPractice as unknown as {
      _handler: (
        ctx: unknown,
        args: { soloPracticeSessionId: Id<"soloPracticeSessions">; completedStep: number }
      ) => Promise<{ advanced: boolean }>;
    })._handler;

    const result = await handler(createCtx(db, "clerk_1"), {
      soloPracticeSessionId: "solo_practice_1" as Id<"soloPracticeSessions">,
      completedStep: 1,
    });

    expect(result).toEqual({ advanced: true });
    expect(db.weeklyGoalRepetitions[0].completedSteps).toEqual([
      {
        completedAt: READY_NOW,
        completedVia: "solo_practice",
        duelId: undefined,
        soloPracticeSessionId: "solo_practice_1",
      },
    ]);
    expect(db.soloPracticeSessions[0]).toMatchObject({
      status: "completed",
      completedAt: READY_NOW,
    });
  });

  it("completeRepetitionSoloPractice refuses incomplete server-owned progress", async () => {
    vi.spyOn(Date, "now").mockReturnValue(READY_NOW);
    const db = new InMemoryDb();
    seedCompletedGoal(db);
    db.soloPracticeSessions.push(soloPracticeSessionDoc());

    const handler = (completeRepetitionSoloPractice as unknown as {
      _handler: (
        ctx: unknown,
        args: { soloPracticeSessionId: Id<"soloPracticeSessions">; completedStep: number }
      ) => Promise<{ advanced: boolean }>;
    })._handler;

    const result = await handler(createCtx(db, "clerk_1"), {
      soloPracticeSessionId: "solo_practice_1" as Id<"soloPracticeSessions">,
      completedStep: 1,
    });

    expect(result).toEqual({ advanced: false });
    expect(db.weeklyGoalRepetitions[0].completedSteps).toEqual([]);
    expect(db.soloPracticeSessions[0].status).toBe("practicing");
  });

  it("recordRepetitionSoloMastery stores unique mastered item indices", async () => {
    vi.spyOn(Date, "now").mockReturnValue(READY_NOW);
    const db = new InMemoryDb();
    seedCompletedGoal(db);
    db.soloPracticeSessions.push(soloPracticeSessionDoc({ language: "es", 
      sessionItems: [
        {
          kind: "word" as const, word: "cat",
          answer: "gato",
          wrongAnswers: ["perro", "pez", "pajaro"],
          themeId: "theme_1" as Id<"themes">,
          themeName: "Animals",
        },
        {
          kind: "word" as const, word: "dog",
          answer: "perro",
          wrongAnswers: ["gato", "pez", "pajaro"],
          themeId: "theme_1" as Id<"themes">,
          themeName: "Animals",
        },
      ],
    }));

    const handler = (recordRepetitionSoloMastery as unknown as {
      _handler: (
        ctx: unknown,
        args: { soloPracticeSessionId: Id<"soloPracticeSessions">; itemIndex: number }
      ) => Promise<{ masteredCount: number; totalCount: number }>;
    })._handler;

    await handler(createCtx(db, "clerk_1"), {
      soloPracticeSessionId: "solo_practice_1" as Id<"soloPracticeSessions">,
      itemIndex: 0,
    });
    const result = await handler(createCtx(db, "clerk_1"), {
      soloPracticeSessionId: "solo_practice_1" as Id<"soloPracticeSessions">,
      itemIndex: 0,
    });

    expect(result).toEqual({ masteredCount: 1, totalCount: 2 });
    expect(db.soloPracticeSessions[0].masteredItemIndices).toEqual([0]);
    expect(db.soloPracticeSessions[0].progressUpdatedAt).toBe(READY_NOW);
  });

  it("recordRepetitionSoloMastery advances repetition for a mastered sentence item", async () => {
    vi.spyOn(Date, "now").mockReturnValue(READY_NOW);
    const db = new InMemoryDb();
    seedCompletedSentenceGoal(db);
    db.soloPracticeSessions.push(sentenceSoloPracticeSessionDoc());

    const handler = (recordRepetitionSoloMastery as unknown as {
      _handler: (
        ctx: unknown,
        args: { soloPracticeSessionId: Id<"soloPracticeSessions">; itemIndex: number }
      ) => Promise<{ masteredCount: number; totalCount: number }>;
    })._handler;

    const result = await handler(createCtx(db, "clerk_1"), {
      soloPracticeSessionId: "solo_practice_1" as Id<"soloPracticeSessions">,
      itemIndex: 0,
    });

    expect(result).toEqual({ masteredCount: 1, totalCount: 1 });
    expect(db.soloPracticeSessions[0].masteredItemIndices).toEqual([0]);
    expect(db.weeklyGoalRepetitions[0].completedSteps).toEqual([
      {
        completedAt: READY_NOW,
        completedVia: "solo_practice",
        duelId: undefined,
        soloPracticeSessionId: "solo_practice_1",
      },
    ]);
    expect(db.soloPracticeSessions[0]).toMatchObject({
      status: "completed",
      completedAt: READY_NOW,
    });
  });

  it("final mastery write advances repetition even if completion was called too early", async () => {
    vi.spyOn(Date, "now").mockReturnValue(READY_NOW);
    const db = new InMemoryDb();
    seedCompletedGoal(db);
    db.soloPracticeSessions.push(soloPracticeSessionDoc());

    const completeHandler = (completeRepetitionSoloPractice as unknown as {
      _handler: (
        ctx: unknown,
        args: { soloPracticeSessionId: Id<"soloPracticeSessions">; completedStep: number }
      ) => Promise<{ advanced: boolean }>;
    })._handler;
    const recordHandler = (recordRepetitionSoloMastery as unknown as {
      _handler: (
        ctx: unknown,
        args: { soloPracticeSessionId: Id<"soloPracticeSessions">; itemIndex: number }
      ) => Promise<{ masteredCount: number; totalCount: number }>;
    })._handler;

    const earlyCompletion = await completeHandler(createCtx(db, "clerk_1"), {
      soloPracticeSessionId: "solo_practice_1" as Id<"soloPracticeSessions">,
      completedStep: 1,
    });
    expect(earlyCompletion).toEqual({ advanced: false });

    await recordHandler(createCtx(db, "clerk_1"), {
      soloPracticeSessionId: "solo_practice_1" as Id<"soloPracticeSessions">,
      itemIndex: 0,
    });

    expect(db.weeklyGoalRepetitions[0].completedSteps).toEqual([
      {
        completedAt: READY_NOW,
        completedVia: "solo_practice",
        duelId: undefined,
        soloPracticeSessionId: "solo_practice_1",
      },
    ]);
    expect(db.soloPracticeSessions[0]).toMatchObject({
      status: "completed",
      completedAt: READY_NOW,
    });
  });

  it.each(["missing", "locked"])("does not advance a duel when its goal is %s", async scenario => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const db = new InMemoryDb();
    if (scenario === "locked") db.weeklyGoals.push(completedGoal({ status: "locked", completedAt: undefined }));
    db.weeklyGoalRepetitions.push(repetitionDoc());
    const patch = vi.spyOn(db, "patch");
    await completeRepetitionDuel({ db } as never, duelDoc() as Doc<"duels">, READY_NOW);
    expect(patch).not.toHaveBeenCalled(); expect(db.weeklyGoalRepetitions[0].completedSteps).toEqual([]);
  });
  it.each(["record", "snapshot"])("refuses to start repetition practice without its %s", async missing => {
    vi.spyOn(Date, "now").mockReturnValue(READY_NOW);
    const db = new InMemoryDb(); seedCompletedGoal(db);
    if (missing === "record") db.weeklyGoalRepetitions.length = 0; else db.weeklyGoalThemeSnapshots.length = 0;
    const insert = vi.spyOn(db, "insert");
    const handler = (startRepetitionSoloPractice as unknown as { _handler: (ctx: unknown, args: { weeklyGoalId: Id<"weeklyGoals"> }) => Promise<unknown> })._handler;
    await expect(handler(createCtx(db, "clerk_1"), { weeklyGoalId: "goal_1" as Id<"weeklyGoals"> })).rejects.toThrow(missing === "record" ? "not ready yet" : "snapshot");
    expect(insert).not.toHaveBeenCalled(); expect(db.soloPracticeSessions).toEqual([]);
  });

  it("does not advance either participant after a repetition duel loses its last life", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const db = new InMemoryDb();
    seedCompletedGoal(db);
    const before = structuredClone(db.weeklyGoalRepetitions);
    const patch = vi.spyOn(db, "patch");
    await completeRepetitionDuel({ db } as never, duelDoc({ livesRemaining: 0 }) as Doc<"duels">, READY_NOW);
    expect(patch).not.toHaveBeenCalled();
    expect(db.weeklyGoalRepetitions).toEqual(before);
  });

  it("completeRepetitionDuel advances both participants with duel completion metadata", async () => {
    const db = new InMemoryDb();
    db.weeklyGoals.push(completedGoal());
    db.weeklyGoalRepetitions.push(
      repetitionDoc({ _id: "repetition_1" as Id<"weeklyGoalRepetitions">, userId: "user_1" as Id<"users"> }),
      repetitionDoc({ _id: "repetition_2" as Id<"weeklyGoalRepetitions">, userId: "user_2" as Id<"users"> })
    );
    const duel = duelDoc();

    await completeRepetitionDuel({ db } as never, duel as Doc<"duels">, READY_NOW);

    expect(db.weeklyGoalRepetitions[0].completedSteps[0]).toMatchObject({
      completedAt: READY_NOW,
      completedVia: "duel",
      duelId: "duel_1",
    });
    expect(db.weeklyGoalRepetitions[1].completedSteps[0]).toMatchObject({
      completedVia: "duel",
      duelId: "duel_1",
    });
  });
});
