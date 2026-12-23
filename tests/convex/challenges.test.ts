import { afterEach, describe, expect, it, vi } from "vitest";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  acceptChallenge,
  getChallenge,
  getPendingChallenges,
  cancelChallenge,
  cleanupExpiredChallengeInvites,
  createChallenge,
  createSelfDuel,
  declineChallenge,
} from "@/convex/challenges";
import { CHALLENGE_INVITE_TTL_MS } from "@/convex/constants";
import {
  createAuthCtx,
  createIndexedQuery,
  findRowById,
  insertRow,
  patchRow,
} from "./testUtils/inMemoryDb";
import { SPANISH_PLAYERS, themeSentence, themeWord } from "@/tests/testUtils/languageFixtures";
import type { PlayerLanguages } from "@/lib/duel/decks";
import type { LearningLanguage } from "@/lib/languages";
import type { ThemeSentenceRound, ThemeWord } from "@/lib/themes/languageVersions";

type UserDoc = Pick<Doc<"users">, "_id" | "_creationTime" | "clerkId" | "email" | "name">;
type FriendDoc = Pick<Doc<"friends">, "_id" | "_creationTime" | "userId" | "friendId">;
type ThemeDoc = Pick<
  Doc<"themes">,
  "_id" | "_creationTime" | "name" | "description" | "contentType" | "createdAt" | "ownerId"
> & {
  words: ThemeWord[];
  sentenceRounds?: ThemeSentenceRound[];
};
type ChallengeDoc = Partial<Doc<"challenges">> &
  Pick<
    Doc<"challenges">,
    | "_id"
    | "_creationTime"
    | "challengerId"
    | "opponentId"
    | "themeIds"
    | "sourceType"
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
    | "status"
    | "currentItemIndex"
    | "challengerAnswered"
    | "opponentAnswered"
    | "challengerScore"
    | "opponentScore"
    | "createdAt"
    | "seed"
  >;
type NotificationDoc = Partial<Doc<"notifications">> &
  Pick<
    Doc<"notifications">,
    | "_id"
    | "_creationTime"
    | "type"
    | "fromUserId"
    | "toUserId"
    | "status"
    | "createdAt"
  >;
type SoloPracticeSessionDoc = Pick<Doc<"soloPracticeSessions">, "_id" | "_creationTime" | "userId" | "themeIds">;
type WeeklyGoalDoc = Pick<Doc<"weeklyGoals">, "_id" | "_creationTime" | "creatorId" | "partnerId" | "themes" | "status">;

type Row = UserDoc | FriendDoc | ThemeDoc | ChallengeDoc | DuelDoc | NotificationDoc | SoloPracticeSessionDoc | WeeklyGoalDoc;
type TableName =
  | "users"
  | "friends"
  | "themes"
  | "challenges"
  | "duels"
  | "notifications"
  | "soloPracticeSessions"
  | "weeklyGoals";

class InMemoryDb {
  public users: UserDoc[] = [];
  public friends: FriendDoc[] = [];
  public themes: ThemeDoc[] = [];
  public challenges: ChallengeDoc[] = [];
  public duels: DuelDoc[] = [];
  public notifications: NotificationDoc[] = [];
  public soloPracticeSessions: SoloPracticeSessionDoc[] = [];
  public weeklyGoals: WeeklyGoalDoc[] = [];

  private counters = {
    challenges: 10,
    duels: 20,
    notifications: 30,
  };

  query(table: TableName) {
    return createIndexedQuery([...this.getTable(table)] as Row[]);
  }

  async get(id: string): Promise<Row | null> {
    return findRowById<Row>(
      [
        this.users,
        this.friends,
        this.themes,
        this.challenges,
        this.duels,
        this.notifications,
        this.soloPracticeSessions,
        this.weeklyGoals,
      ],
      id
    );
  }

  async patch(id: string, value: Record<string, unknown>) {
    patchRow<Row>(this.getTable(this.findTableForId(id)) as Row[], id, value);
  }

  async insert(table: "challenges" | "duels" | "notifications", value: Record<string, unknown>) {
    if (table === "challenges") {
      const inserted = insertRow<ChallengeDoc>(this.challenges, "challenge", this.counters.challenges, value);
      this.counters.challenges = inserted.nextCounter;
      return inserted.id as Id<"challenges">;
    }
    if (table === "duels") {
      const inserted = insertRow<DuelDoc>(this.duels, "duel", this.counters.duels, value);
      this.counters.duels = inserted.nextCounter;
      return inserted.id as Id<"duels">;
    }
    const inserted = insertRow<NotificationDoc>(this.notifications, "notification", this.counters.notifications, value);
    this.counters.notifications = inserted.nextCounter;
    return inserted.id as Id<"notifications">;
  }

  private getTable(table: TableName) {
    switch (table) {
      case "users":
        return this.users;
      case "friends":
        return this.friends;
      case "themes":
        return this.themes;
      case "challenges":
        return this.challenges;
      case "duels":
        return this.duels;
      case "notifications":
        return this.notifications;
      case "soloPracticeSessions":
        return this.soloPracticeSessions;
      case "weeklyGoals":
        return this.weeklyGoals;
    }
  }

  private findTableForId(id: string): TableName {
    if (id.startsWith("user_")) return "users";
    if (id.startsWith("friend_")) return "friends";
    if (id.startsWith("theme_")) return "themes";
    if (id.startsWith("challenge_")) return "challenges";
    if (id.startsWith("duel_")) return "duels";
    if (id.startsWith("notification_")) return "notifications";
    if (id.startsWith("solo_")) return "soloPracticeSessions";
    if (id.startsWith("goal_")) return "weeklyGoals";
    throw new Error(`Unsupported id: ${id}`);
  }
}

function createCtx(db: InMemoryDb, identitySubject: string | null) {
  return createAuthCtx(db, identitySubject, {
    scheduler: { runAfter: async () => undefined },
  });
}

function userDoc(overrides: Partial<UserDoc> = {}): UserDoc {
  return {
    _id: "user_1" as Id<"users">,
    _creationTime: 1,
    clerkId: "clerk_1",
    email: "user@example.com",
    name: "User",
    ...overrides,
  };
}

function friendDoc(overrides: Partial<FriendDoc> = {}): FriendDoc {
  return {
    _id: "friend_1" as Id<"friends">,
    _creationTime: 1,
    userId: "user_1" as Id<"users">,
    friendId: "user_2" as Id<"users">,
    ...overrides,
  };
}

function themeDoc(overrides: Partial<ThemeDoc> = {}): ThemeDoc {
  return {
    _id: "theme_1" as Id<"themes">,
    _creationTime: 1,
    name: "Animals",
    description: "Animals",
    contentType: "word",
    createdAt: 1,
    ownerId: "user_1" as Id<"users">,
    words: [
      themeWord({ word: "cat", answer: "gato", wrongAnswers: ["perro", "pez", "ave"] }),
      themeWord({ word: "dog", answer: "perro", wrongAnswers: ["gato", "pez", "ave"] }),
    ],
    ...overrides,
  };
}

function challengeDoc(overrides: Partial<ChallengeDoc> = {}): ChallengeDoc {
  return {
    _id: "challenge_1" as Id<"challenges">,
    _creationTime: 1,
    challengerId: "user_1" as Id<"users">,
    opponentId: "user_2" as Id<"users">,
    themeIds: ["theme_1" as Id<"themes">],
    languages: SPANISH_PLAYERS,
    sourceType: "normal",
    duelMode: "pvp",
    status: "pending",
    createdAt: 1_000,
    ...overrides,
  };
}

function notificationDoc(overrides: Partial<Extract<Doc<"notifications">, { type: "challenge_invite" }>> = {}): NotificationDoc {
  return {
    _id: "notification_1" as Id<"notifications">,
    _creationTime: 1,
    type: "challenge_invite",
    fromUserId: "user_1" as Id<"users">,
    toUserId: "user_2" as Id<"users">,
    status: "pending",
    createdAt: 1_000,
    payload: { themeName: "Basics", duelDifficultyPreset: "easy", challengeId: "challenge_1" as Id<"challenges">, duelMode: "pvp", languages: SPANISH_PLAYERS },
    ...overrides,
  };
}

function seedUsersAndTheme(db: InMemoryDb) {
  db.users.push(
    userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
    userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" })
  );
  db.themes.push(themeDoc());
}

const createChallengeHandler = (createChallenge as unknown as {
  _handler: (
    ctx: unknown,
    args: {
      opponentId: Id<"users">;
      themeIds: Id<"themes">[];
      duelDifficultyPreset?: "easy" | "medium" | "hard";
      duelMode: "pvp" | "pve" | "relay" | "tbt";
      languages: PlayerLanguages;
    }
  ) => Promise<Id<"challenges">>;
})._handler;
const acceptChallengeHandler = (acceptChallenge as unknown as {
  _handler: (ctx: unknown, args: { challengeId: Id<"challenges">; language?: LearningLanguage }) => Promise<{ duelId: Id<"duels"> }>;
})._handler;
const declineChallengeHandler = (declineChallenge as unknown as {
  _handler: (ctx: unknown, args: { challengeId: Id<"challenges"> }) => Promise<void>;
})._handler;
const cleanupExpiredChallengeInvitesHandler = (cleanupExpiredChallengeInvites as unknown as {
  _handler: (ctx: unknown, args: Record<string, never>) => Promise<void>;
})._handler;
const createSelfDuelHandler = (createSelfDuel as unknown as {
  _handler: (
    ctx: unknown,
    args: {
      themeIds: Id<"themes">[];
      language: LearningLanguage;
      duelDifficultyPreset?: "easy" | "medium" | "hard";
    }
  ) => Promise<{ duelId: Id<"duels"> }>;
})._handler;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("challenge backend", () => {
  it("creates a challenge for friends and sends a pending invite notification", async () => {
    vi.spyOn(Date, "now").mockReturnValue(10_000);
    const db = new InMemoryDb();
    seedUsersAndTheme(db);
    db.friends.push(friendDoc());

    const challengeId = await createChallengeHandler(createCtx(db, "clerk_1"), {
        languages: SPANISH_PLAYERS,
      opponentId: "user_2" as Id<"users">,
      themeIds: ["theme_1" as Id<"themes">, "theme_1" as Id<"themes">],
      duelDifficultyPreset: "medium",
      duelMode: "pve",
    });

    expect(challengeId).toBe("challenge_10");
    expect(db.challenges[0]).toMatchObject({
      challengerId: "user_1",
      opponentId: "user_2",
      themeIds: ["theme_1"],
      status: "pending",
      duelDifficultyPreset: "medium",
      duelMode: "pve",
      createdAt: 10_000,
    });
    expect(db.notifications[0]).toMatchObject({
      type: "challenge_invite",
      fromUserId: "user_1",
      toUserId: "user_2",
      status: "pending",
      payload: expect.objectContaining({ duelMode: "pve" }),
    });
  });

  it("creates a relay challenge with sentence themes", async () => {
    // Relay now supports sentence decks, so a relay challenge over a sentence
    // theme is accepted like any other.
    vi.spyOn(Date, "now").mockReturnValue(10_000);
    const db = new InMemoryDb();
    seedUsersAndTheme(db);
    db.friends.push(friendDoc());
    db.themes[0] = themeDoc({
      contentType: "sentence",
      words: [],
      sentenceRounds: [
        themeSentence({
          englishPrompt: "I eat bread",
          targetSentence: "Yo como pan",
          distractors: ["tú", "bebes"],
        }),
      ],
    });

    const challengeId = await createChallengeHandler(createCtx(db, "clerk_1"), {
        languages: SPANISH_PLAYERS,
      opponentId: "user_2" as Id<"users">,
      themeIds: ["theme_1" as Id<"themes">],
      duelMode: "relay",
    });

    expect(challengeId).toBe("challenge_10");
    expect(db.challenges[0]).toMatchObject({
      status: "pending",
      duelMode: "relay",
      themeIds: ["theme_1"],
    });
  });

  it("creates a Tag Team challenge with sentence themes", async () => {
    vi.spyOn(Date, "now").mockReturnValue(10_000);
    const db = new InMemoryDb();
    seedUsersAndTheme(db);
    db.friends.push(friendDoc());
    db.themes[0] = themeDoc({
      contentType: "sentence",
      words: [],
      sentenceRounds: [
        themeSentence({
          englishPrompt: "I eat bread",
          targetSentence: "Yo como pan",
          distractors: ["tú", "bebes"],
        }),
      ],
    });

    const challengeId = await createChallengeHandler(createCtx(db, "clerk_1"), {
        languages: SPANISH_PLAYERS,
      opponentId: "user_2" as Id<"users">,
      themeIds: ["theme_1" as Id<"themes">],
      duelMode: "tbt",
    });

    expect(challengeId).toBe("challenge_10");
    expect(db.challenges[0]).toMatchObject({
      status: "pending",
      duelMode: "tbt",
      themeIds: ["theme_1"],
    });
    expect(db.notifications[0].payload).toMatchObject({ duelMode: "tbt" });
  });

  it("rejects Tag Team challenge creation with word themes", async () => {
    const db = new InMemoryDb();
    seedUsersAndTheme(db);
    db.friends.push(friendDoc());

    await expect(
      createChallengeHandler(createCtx(db, "clerk_1"), {
        languages: SPANISH_PLAYERS,
        opponentId: "user_2" as Id<"users">,
        themeIds: ["theme_1" as Id<"themes">],
        duelMode: "tbt",
      })
    ).rejects.toThrow("Tag Team duels require sentence themes");
  });

  it("rejects challenge creation when opponent is missing, not a friend, or self", async () => {
    const db = new InMemoryDb();
    seedUsersAndTheme(db);

    await expect(
      createChallengeHandler(createCtx(db, "clerk_1"), {
        languages: SPANISH_PLAYERS,
        opponentId: "user_missing" as Id<"users">,
        themeIds: ["theme_1" as Id<"themes">],
        duelMode: "pvp",
      })
    ).rejects.toThrow("Opponent not found");

    await expect(
      createChallengeHandler(createCtx(db, "clerk_1"), {
        languages: SPANISH_PLAYERS,
        opponentId: "user_2" as Id<"users">,
        themeIds: ["theme_1" as Id<"themes">],
        duelMode: "pvp",
      })
    ).rejects.toThrow("You can only challenge friends");

    await expect(
      createChallengeHandler(createCtx(db, "clerk_1"), {
        languages: SPANISH_PLAYERS,
        opponentId: "user_1" as Id<"users">,
        themeIds: ["theme_1" as Id<"themes">],
        duelMode: "pvp",
      })
    ).rejects.toThrow("Cannot challenge yourself");
  });

  it("accepts a pending challenge for the recipient and creates a duel", async () => {
    vi.spyOn(Date, "now").mockReturnValue(20_000);
    const db = new InMemoryDb();
    seedUsersAndTheme(db);
    db.challenges.push(challengeDoc({ duelMode: "pve" }));
    db.notifications.push(notificationDoc({ payload: { themeName: "Basics", duelDifficultyPreset: "easy", challengeId: "challenge_1" as Id<"challenges">, duelMode: "pve", languages: SPANISH_PLAYERS } }));

    const result = await acceptChallengeHandler(createCtx(db, "clerk_2"), {
      challengeId: "challenge_1" as Id<"challenges">,
    });

    expect(result).toEqual({ duelId: "duel_20" });
    expect(db.challenges[0]).toMatchObject({
      status: "accepted",
      acceptedAt: 20_000,
      resolvedAt: 20_000,
      duelId: "duel_20",
    });
    expect(db.duels[0]).toMatchObject({
      challengerId: "user_1",
      opponentId: "user_2",
      status: "active",
      sourceType: "normal",
      duelMode: "pve",
      hintPoolUsed: [],
      sentenceHintPoolUsed: [],
      currentQuestionHintFired: false,
    });
    expect(db.notifications[0].status).toBe("dismissed");
  });

  it("accepts a relay challenge whose themes build sentence rounds into a relay duel", async () => {
    vi.spyOn(Date, "now").mockReturnValue(20_000);
    const db = new InMemoryDb();
    seedUsersAndTheme(db);
    db.themes[0] = themeDoc({
      contentType: "sentence",
      words: [],
      sentenceRounds: [
        themeSentence({
          englishPrompt: "I eat bread",
          targetSentence: "Yo como pan",
          distractors: ["tú", "bebes"],
        }),
      ],
    });
    db.challenges.push(challengeDoc({ duelMode: "relay" }));
    db.notifications.push(notificationDoc({ payload: { themeName: "Basics", duelDifficultyPreset: "easy", challengeId: "challenge_1" as Id<"challenges">, duelMode: "relay", languages: SPANISH_PLAYERS } }));

    const result = await acceptChallengeHandler(createCtx(db, "clerk_2"), {
      challengeId: "challenge_1" as Id<"challenges">,
    });

    expect(result).toEqual({ duelId: "duel_20" });
    expect(db.challenges[0]).toMatchObject({ status: "accepted", duelId: "duel_20" });
    expect(db.duels[0]).toMatchObject({ duelMode: "relay", status: "active" });
    expect(db.notifications[0].status).toBe("dismissed");
  });

  it("accepts a Tag Team challenge and creates a sentence-only duel with turn state", async () => {
    vi.spyOn(Date, "now").mockReturnValue(20_000);
    const db = new InMemoryDb();
    seedUsersAndTheme(db);
    db.themes[0] = themeDoc({
      contentType: "sentence",
      words: [],
      sentenceRounds: [
        themeSentence({
          englishPrompt: "I eat bread",
          targetSentence: "Yo como pan",
          distractors: ["tú", "bebes"],
        }),
      ],
    });
    db.challenges.push(challengeDoc({ duelMode: "tbt" }));
    db.notifications.push(notificationDoc({ payload: { themeName: "Basics", duelDifficultyPreset: "easy", challengeId: "challenge_1" as Id<"challenges">, duelMode: "tbt", languages: SPANISH_PLAYERS } }));

    const result = await acceptChallengeHandler(createCtx(db, "clerk_2"), {
      challengeId: "challenge_1" as Id<"challenges">,
    });

    expect(result).toEqual({ duelId: "duel_20" });
    expect(db.duels[0]).toMatchObject({
      duelMode: "tbt",
      status: "active",
      tbtTurn: "challenger",
    });
    expect(db.duels[0].decks.es?.duelQuestions?.[0]).toMatchObject({ kind: "sentence" });
    expect(db.notifications[0].status).toBe("dismissed");
  });

  it("rejects expired and wrong-recipient accept attempts", async () => {
    vi.spyOn(Date, "now").mockReturnValue(1_000 + CHALLENGE_INVITE_TTL_MS + 1);
    const db = new InMemoryDb();
    seedUsersAndTheme(db);
    db.users.push(userDoc({ _id: "user_3" as Id<"users">, clerkId: "clerk_3" }));
    db.challenges.push(challengeDoc());
    db.notifications.push(notificationDoc());

    await expect(
      acceptChallengeHandler(createCtx(db, "clerk_1"), {
        challengeId: "challenge_1" as Id<"challenges">,
      })
    ).rejects.toThrow("Only the invited opponent can respond to this challenge");

    await expect(
      acceptChallengeHandler(createCtx(db, "clerk_3"), {
        challengeId: "challenge_1" as Id<"challenges">,
      })
    ).rejects.toThrow("User not part of this challenge");

    await expect(
      acceptChallengeHandler(createCtx(db, "clerk_2"), {
        challengeId: "challenge_1" as Id<"challenges">,
      })
    ).rejects.toThrow("Challenge has expired");
    expect(db.challenges[0]).toMatchObject({ status: "pending" });
    expect(db.duels).toHaveLength(0);
    expect(db.notifications[0].status).toBe("pending");
  });

  it("declines a pending challenge for the recipient and rejects wrong-recipient decline", async () => {
    vi.spyOn(Date, "now").mockReturnValue(30_000);
    const db = new InMemoryDb();
    seedUsersAndTheme(db);
    db.users.push(userDoc({ _id: "user_3" as Id<"users">, clerkId: "clerk_3" }));
    db.challenges.push(challengeDoc());
    db.notifications.push(notificationDoc());

    await expect(
      declineChallengeHandler(createCtx(db, "clerk_1"), {
        challengeId: "challenge_1" as Id<"challenges">,
      })
    ).rejects.toThrow("Only the invited opponent can respond to this challenge");

    await expect(
      declineChallengeHandler(createCtx(db, "clerk_3"), {
        challengeId: "challenge_1" as Id<"challenges">,
      })
    ).rejects.toThrow("User not part of this challenge");

    await declineChallengeHandler(createCtx(db, "clerk_2"), {
      challengeId: "challenge_1" as Id<"challenges">,
    });

    expect(db.challenges[0]).toMatchObject({ status: "declined", resolvedAt: 30_000 });
    expect(db.notifications[0].status).toBe("dismissed");
  });

  it("auto-expires old pending challenges from challenge records", async () => {
    vi.spyOn(Date, "now").mockReturnValue(1_000 + CHALLENGE_INVITE_TTL_MS + 1);
    const db = new InMemoryDb();
    seedUsersAndTheme(db);
    db.challenges.push(
      challengeDoc({ _id: "challenge_1" as Id<"challenges">, createdAt: 1_000 }),
      challengeDoc({ _id: "challenge_2" as Id<"challenges">, createdAt: 1_000 + CHALLENGE_INVITE_TTL_MS })
    );
    db.notifications.push(notificationDoc({ _id: "notification_1" as Id<"notifications"> }));

    await cleanupExpiredChallengeInvitesHandler(createCtx(db, "clerk_1"), {});

    expect(db.challenges[0]).toMatchObject({ status: "cancelled", resolvedAt: 1_000 + CHALLENGE_INVITE_TTL_MS + 1 });
    expect(db.challenges[1].status).toBe("pending");
    expect(db.notifications[0].status).toBe("dismissed");
  });
});

describe("createSelfDuel", () => {
  it("creates a self-duel as a normal pve duel without challenges or notifications", async () => {
    vi.spyOn(Date, "now").mockReturnValue(40_000);
    const db = new InMemoryDb();
    seedUsersAndTheme(db);

    const result = await createSelfDuelHandler(createCtx(db, "clerk_1"), {
      language: "es",
      themeIds: ["theme_1" as Id<"themes">, "theme_1" as Id<"themes">],
      duelDifficultyPreset: "medium",
    });

    expect(result.duelId).toBe("duel_20");
    expect(db.challenges).toHaveLength(0);
    expect(db.notifications).toHaveLength(0);
    expect(db.duels[0]).toMatchObject({
      challengerId: "user_1",
      opponentId: "user_1",
      status: "active",
      sourceType: "normal",
      duelMode: "pve",
      duelDifficultyPreset: "medium",
      createdAt: 40_000,
    });
    // Self-duels force PvE, so they never carry relay turn state.
    expect(db.duels[0].relayPicker).toBeUndefined();
  });

  it("rejects empty themeIds with INVALID_INPUT", async () => {
    const db = new InMemoryDb();
    seedUsersAndTheme(db);

    await expect(
      createSelfDuelHandler(createCtx(db, "clerk_1"), { themeIds: [], language: "es" })
    ).rejects.toMatchObject({ data: { code: "INVALID_INPUT" } });
  });

  it("rejects inaccessible themes with NOT_FOUND", async () => {
    const db = new InMemoryDb();
    seedUsersAndTheme(db);

    await expect(
      createSelfDuelHandler(createCtx(db, "clerk_1"), {
      language: "es",
        themeIds: ["theme_missing" as Id<"themes">],
      })
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
  });
});


describe("challenge read and cancel boundaries", () => {
  const call = (fn: unknown, ctx: unknown, args: Record<string, unknown> = {}): Promise<unknown> =>
    (fn as { _handler: (ctx: unknown, args: Record<string, unknown>) => Promise<unknown> })._handler(ctx, args);
  it.each([null, "missing", "outsider"])("does not disclose a challenge to %s", async identity => {
    const db = new InMemoryDb();
    seedUsersAndTheme(db);
    db.users.push(userDoc({ _id: "user_outsider" as Id<"users">, clerkId: "outsider" }));
    db.challenges.push(challengeDoc());
    await expect(call(getChallenge, createCtx(db, identity), { challengeId: "challenge_1" })).resolves.toBeNull();
  });
  it.each(["clerk_1", "clerk_2"])("returns the challenge to participant %s", async identity => {
    const db = new InMemoryDb();
    seedUsersAndTheme(db);
    db.challenges.push(challengeDoc());
    await expect(call(getChallenge, createCtx(db, identity), { challengeId: "challenge_1" })).resolves.toEqual({ challenge: db.challenges[0] });
    await expect(call(getChallenge, createCtx(db, identity), { challengeId: "missing" })).resolves.toBeNull();
  });
  it("lists only pending invites addressed to the viewer and projects deleted senders as null", async () => {
    const db = new InMemoryDb();
    seedUsersAndTheme(db);
    db.challenges.push(challengeDoc(), challengeDoc({ _id: "challenge_deleted" as Id<"challenges">, challengerId: "user_deleted" as Id<"users"> }), challengeDoc({ _id: "challenge_accepted" as Id<"challenges">, status: "accepted" }), challengeDoc({ languages: SPANISH_PLAYERS,  _id: "challenge_outgoing" as Id<"challenges">, challengerId: "user_2" as Id<"users">, opponentId: "user_1" as Id<"users"> }));
    const list = await call(getPendingChallenges, createCtx(db, "clerk_2")) as Array<{ challenge: ChallengeDoc; challenger: unknown }>;
    expect(list.map(row => row.challenge._id)).toEqual(["challenge_1", "challenge_deleted"]);
    expect(list[0].challenger).toMatchObject({ _id: "user_1" });
    expect(list[0].challenger).not.toHaveProperty("email");
    expect(list[1].challenger).toBeNull();
    await expect(call(getPendingChallenges, createCtx(db, null))).resolves.toEqual([]);
  });
  it("cancels a pending invite and dismisses only its recipient's linked notifications", async () => {
    vi.spyOn(Date, "now").mockReturnValue(5000);
    const db = new InMemoryDb();
    seedUsersAndTheme(db);
    db.challenges.push(challengeDoc());
    db.notifications.push(notificationDoc(), notificationDoc({ _id: "notification_read" as Id<"notifications">, status: "read" }), notificationDoc({ _id: "notification_other" as Id<"notifications">, payload: { themeName: "Basics", duelDifficultyPreset: "easy", challengeId: "challenge_other" as Id<"challenges">, duelMode: "pvp", languages: SPANISH_PLAYERS } }));
    await expect(call(cancelChallenge, createCtx(db, "clerk_1"), { challengeId: "challenge_1" })).resolves.toBeUndefined();
    expect(db.challenges[0]).toMatchObject({ status: "cancelled", resolvedAt: 5000 });
    expect(db.notifications.map(row => row.status)).toEqual(["dismissed", "dismissed", "pending"]);
  });
  it.each(["recipient", "accepted"])("rejects cancellation by %s without changing the invite", async state => {
    const db = new InMemoryDb();
    seedUsersAndTheme(db);
    db.challenges.push(challengeDoc({ status: state === "accepted" ? "accepted" : "pending" }));
    db.notifications.push(notificationDoc());
    const before = structuredClone(db.challenges[0]);
    await expect(call(cancelChallenge, createCtx(db, state === "recipient" ? "clerk_2" : "clerk_1"), { challengeId: "challenge_1" })).rejects.toThrow(state === "recipient" ? "Only challenger" : "Can only cancel pending");
    expect(db.challenges[0]).toEqual(before);
    expect(db.notifications[0].status).toBe("pending");
  });
});
