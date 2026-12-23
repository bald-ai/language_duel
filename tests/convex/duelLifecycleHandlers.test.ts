import { afterEach, describe, expect, it, vi } from "vitest";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  createChallenge,
  acceptChallenge,
  acceptChallengeFromNotification,
  declineChallenge,
  declineChallengeFromNotification,
} from "@/convex/challenges";
import { stopDuel } from "@/convex/duels";
import {
  createAuthCtx,
  createIndexedQuery,
  findRowById,
  insertRow,
  patchRow,
} from "./testUtils/inMemoryDb";
import { SPANISH_PLAYERS, sameLanguageDuel, themeWord } from "@/tests/testUtils/languageFixtures";
import type { ThemeWord } from "@/lib/themes/languageVersions";

type UserDoc = Pick<
  Doc<"users">,
  "_id" | "_creationTime" | "clerkId" | "email" | "name" | "imageUrl"
>;

type ThemeDoc = Pick<
  Doc<"themes">,
  "_id" | "_creationTime" | "name" | "description" | "contentType" | "createdAt" | "ownerId"
> & {
  words: ThemeWord[];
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
type FriendDoc = Pick<Doc<"friends">, "_id" | "_creationTime" | "userId" | "friendId">;

type Row = UserDoc | ThemeDoc | ChallengeDoc | DuelDoc | NotificationDoc | FriendDoc;
type TableRows = Array<Row>;

class InMemoryDb {
  public users: UserDoc[] = [];
  public themes: ThemeDoc[] = [];
  public challenges: ChallengeDoc[] = [];
  public duels: DuelDoc[] = [];
  public notifications: NotificationDoc[] = [];
  public friends: FriendDoc[] = [];

  private counters = {
    challenges: 10,
    duels: 10,
    notifications: 10,
  };

  query(table: "users" | "themes" | "challenges" | "duels" | "notifications" | "friends") {
    return createIndexedQuery([...this.getTable(table)] as TableRows);
  }

  async get(id: string): Promise<Row | null> {
    return findRowById<Row>(
      [this.users, this.themes, this.challenges, this.duels, this.notifications, this.friends],
      id
    );
  }

  async patch(id: string, value: Record<string, unknown>): Promise<void> {
    const table = this.findTableForId(id);
    patchRow<Row>(this.getTable(table) as TableRows, id, value);
  }

  async insert(
    table: "challenges" | "duels" | "notifications",
    value: Record<string, unknown>
  ): Promise<Id<"challenges"> | Id<"duels"> | Id<"notifications">> {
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

    if (table === "duels") {
      const inserted = insertRow<DuelDoc>(this.duels, "duel", this.counters.duels, value);
      this.counters.duels = inserted.nextCounter;
      return inserted.id as Id<"duels">;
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

  private getTable(table: "users" | "themes" | "challenges" | "duels" | "notifications" | "friends") {
    switch (table) {
      case "users":
        return this.users;
      case "themes":
        return this.themes;
      case "challenges":
        return this.challenges;
      case "duels":
        return this.duels;
      case "notifications":
        return this.notifications;
      case "friends":
        return this.friends;
    }
  }

  private findTableForId(id: string): "users" | "themes" | "challenges" | "duels" | "notifications" {
    if (id.startsWith("user_")) return "users";
    if (id.startsWith("theme_")) return "themes";
    if (id.startsWith("challenge_")) return "challenges";
    if (id.startsWith("duel_")) return "duels";
    if (id.startsWith("notification_")) return "notifications";
    throw new Error(`Unsupported id: ${id}`);
  }
}

function createCtx(db: InMemoryDb, identitySubject: string | null) {
  return createAuthCtx(db, identitySubject, {
    runQuery: async (_query: unknown, args: { themeId: Id<"themes"> }) =>
      db.themes.find((theme) => theme._id === args.themeId) ?? null,
    scheduler: {
      runAfter: async () => undefined,
    },
  });
}

function userDoc(overrides: Partial<UserDoc> = {}): UserDoc {
  return {
    _id: "user_1" as Id<"users">,
    _creationTime: 1,
    clerkId: "clerk_1",
    email: "user@example.com",
    name: "User",
    imageUrl: "https://example.com/user.png",
    ...overrides,
  };
}

function themeDoc(overrides: Partial<ThemeDoc> = {}): ThemeDoc {
  return {
    _id: "theme_1" as Id<"themes">,
    _creationTime: 1,
    name: "Animals",
    description: "Words about animals",
    contentType: "word",
    createdAt: 1,
    ownerId: "user_1" as Id<"users">,
    words: [
      themeWord({ word: "cat", answer: "kocka", wrongAnswers: ["strom", "most", "more"] }),
      themeWord({ word: "dog", answer: "pes", wrongAnswers: ["dom", "vlak", "mesto"] }),
      themeWord({ word: "bird", answer: "vtak", wrongAnswers: ["auto", "pole", "rieka"] }),
    ],
    ...overrides,
  };
}

function challengeDoc(overrides: Partial<ChallengeDoc> = {}): ChallengeDoc {
  return { languages: SPANISH_PLAYERS, 
    _id: "challenge_1" as Id<"challenges">,
    _creationTime: 1,
    challengerId: "user_1" as Id<"users">,
    opponentId: "user_2" as Id<"users">,
    themeIds: ["theme_1" as Id<"themes">],
    sourceType: "normal",
    duelMode: "pvp",
    status: "pending",
    duelDifficultyPreset: "hard",
    createdAt: 1,
    ...overrides,
  };
}

function duelDoc(overrides: Partial<DuelDoc> = {}): DuelDoc {
  return {
    _id: "duel_1" as Id<"duels">,
    _creationTime: 1,
    challengerId: "user_1" as Id<"users">,
    opponentId: "user_2" as Id<"users">,
    themeIds: ["theme_1" as Id<"themes">],
    ...sameLanguageDuel({ sessionItems: [] }),
    sourceType: "normal",
    duelMode: "pvp",
    status: "active",
    currentItemIndex: 0,
    challengerAnswered: false,
    opponentAnswered: false,
    challengerScore: 0,
    opponentScore: 0,
    createdAt: 1,
    hintPoolUsed: [],
    sentenceHintPoolUsed: [],
    currentQuestionHintFired: false,
    seed: 123,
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
    createdAt: 1,
    payload: {
      challengeId: "challenge_1" as Id<"challenges">,
      themeName: "Animals",
      duelDifficultyPreset: "hard",
      duelMode: "pvp",
      languages: SPANISH_PLAYERS,
    },
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("duel lifecycle handlers", () => {
  it("createChallenge rejects self-challenges", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }));
    db.themes.push(themeDoc());

    const handler = (createChallenge as unknown as {
      _handler: (
        ctx: unknown,
        args: {
          opponentId: Id<"users">;
          themeIds: Id<"themes">[];
          duelDifficultyPreset?: "easy" | "medium" | "hard";
          duelMode: "pvp" | "pve";
        }
      ) => Promise<Id<"challenges">>;
    })._handler;

    await expect(
      handler(createCtx(db, "clerk_1"), {
        opponentId: "user_1" as Id<"users">,
        themeIds: ["theme_1" as Id<"themes">],
        duelMode: "pvp",
      })
    ).rejects.toThrow("Cannot challenge yourself");

    expect(db.challenges).toHaveLength(0);
  });

  it("createChallenge rejects normal challenges when users are not friends", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
      userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" })
    );
    db.themes.push(themeDoc());

    const handler = (createChallenge as unknown as {
      _handler: (
        ctx: unknown,
        args: {
          opponentId: Id<"users">;
          themeIds: Id<"themes">[];
          duelDifficultyPreset?: "easy" | "medium" | "hard";
          duelMode: "pvp" | "pve";
        }
      ) => Promise<Id<"challenges">>;
    })._handler;

    await expect(
      handler(createCtx(db, "clerk_1"), {
        opponentId: "user_2" as Id<"users">,
        themeIds: ["theme_1" as Id<"themes">],
        duelMode: "pvp",
      })
    ).rejects.toThrow("You can only challenge friends");

    expect(db.challenges).toHaveLength(0);
  });

  it("acceptChallenge creates a duel and resolves the challenge invite", async () => {
    vi.spyOn(Date, "now").mockReturnValue(5_000);

    const db = new InMemoryDb();
    db.users.push(
      userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
      userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" })
    );
    db.themes.push(themeDoc());
    db.challenges.push(challengeDoc({ duelMode: "pve" }));

    const handler = (acceptChallenge as unknown as {
      _handler: (ctx: unknown, args: { challengeId: Id<"challenges"> }) => Promise<{ duelId: Id<"duels"> }>;
    })._handler;

    const result = await handler(createCtx(db, "clerk_2"), {
      challengeId: "challenge_1" as Id<"challenges">,
    });

    expect(result.duelId).toBe("duel_10");
    expect(db.challenges[0]).toMatchObject({
      status: "accepted",
      acceptedAt: 5_000,
      resolvedAt: 5_000,
      duelId: "duel_10",
    });
    expect(db.duels[0]).toMatchObject({
      _id: "duel_10",
      challengeId: "challenge_1",
      challengerId: "user_1",
      opponentId: "user_2",
      sourceType: "normal",
      duelMode: "pve",
      status: "active",
      currentItemIndex: 0,
      challengerScore: 0,
      opponentScore: 0,
      questionStartTime: 5_000,
      hintPoolUsed: [],
      sentenceHintPoolUsed: [],
      currentQuestionHintFired: false,
    });
    expect(db.duels[0].decks.es?.sessionItems).toHaveLength(3);
    expect(db.duels[0].decks.es?.duelQuestions).toHaveLength(3);
  });

  it("acceptChallenge rejects non-pending challenges", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
      userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" })
    );
    db.themes.push(themeDoc());
    db.challenges.push(challengeDoc({ status: "accepted" }));

    const handler = (acceptChallenge as unknown as {
      _handler: (ctx: unknown, args: { challengeId: Id<"challenges"> }) => Promise<{ duelId: Id<"duels"> }>;
    })._handler;

    await expect(handler(createCtx(db, "clerk_2"), {
      challengeId: "challenge_1" as Id<"challenges">,
    })).rejects.toThrow("Challenge is no longer pending");
    expect(db.duels).toHaveLength(0);
  });

  it("acceptChallenge blocks challenger from accepting as opponent", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
      userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" })
    );
    db.themes.push(themeDoc());
    db.challenges.push(challengeDoc());

    const handler = (acceptChallenge as unknown as {
      _handler: (ctx: unknown, args: { challengeId: Id<"challenges"> }) => Promise<{ duelId: Id<"duels"> }>;
    })._handler;

    await expect(handler(createCtx(db, "clerk_1"), {
      challengeId: "challenge_1" as Id<"challenges">,
    })).rejects.toThrow("Only the invited opponent can respond to this challenge");
  });

  it("acceptChallenge blocks unrelated third-party users", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
      userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" }),
      userDoc({ _id: "user_3" as Id<"users">, clerkId: "clerk_3" })
    );
    db.themes.push(themeDoc());
    db.challenges.push(challengeDoc());

    const handler = (acceptChallenge as unknown as {
      _handler: (ctx: unknown, args: { challengeId: Id<"challenges"> }) => Promise<{ duelId: Id<"duels"> }>;
    })._handler;

    await expect(handler(createCtx(db, "clerk_3"), {
      challengeId: "challenge_1" as Id<"challenges">,
    })).rejects.toThrow("User not part of this challenge");
  });

  it("acceptChallengeFromNotification creates a duel and dismisses the notification", async () => {
    vi.spyOn(Date, "now").mockReturnValue(7_000);

    const db = new InMemoryDb();
    db.users.push(
      userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
      userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" })
    );
    db.themes.push(themeDoc());
    db.challenges.push(challengeDoc());
    db.notifications.push(notificationDoc());

    const handler = (acceptChallengeFromNotification as unknown as {
      _handler: (
        ctx: unknown,
        args: { notificationId: Id<"notifications"> }
      ) => Promise<{ success: boolean; duelId: Id<"duels"> }>;
    })._handler;

    const result = await handler(createCtx(db, "clerk_2"), {
      notificationId: "notification_1" as Id<"notifications">,
    });

    expect(result).toEqual({ success: true, duelId: "duel_10" });
    expect(db.notifications[0].status).toBe("dismissed");
    expect(db.challenges[0].status).toBe("accepted");
    expect(db.challenges[0].duelId).toBe("duel_10");
    expect(db.duels[0].status).toBe("active");
  });

  it("declineChallenge resolves a pending invite without creating a duel", async () => {
    vi.spyOn(Date, "now").mockReturnValue(8_000);

    const db = new InMemoryDb();
    db.users.push(
      userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
      userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" })
    );
    db.challenges.push(challengeDoc());

    const handler = (declineChallenge as unknown as {
      _handler: (ctx: unknown, args: { challengeId: Id<"challenges"> }) => Promise<void>;
    })._handler;

    await handler(createCtx(db, "clerk_2"), {
      challengeId: "challenge_1" as Id<"challenges">,
    });

    expect(db.challenges[0]).toMatchObject({
      status: "declined",
      resolvedAt: 8_000,
    });
    expect(db.duels).toHaveLength(0);
  });

  it("declineChallenge blocks challenger from declining as opponent", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
      userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" })
    );
    db.challenges.push(challengeDoc());

    const handler = (declineChallenge as unknown as {
      _handler: (ctx: unknown, args: { challengeId: Id<"challenges"> }) => Promise<void>;
    })._handler;

    await expect(handler(createCtx(db, "clerk_1"), {
      challengeId: "challenge_1" as Id<"challenges">,
    })).rejects.toThrow("Only the invited opponent can respond to this challenge");
  });

  it("declineChallenge blocks unrelated third-party users", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
      userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" }),
      userDoc({ _id: "user_3" as Id<"users">, clerkId: "clerk_3" })
    );
    db.challenges.push(challengeDoc());

    const handler = (declineChallenge as unknown as {
      _handler: (ctx: unknown, args: { challengeId: Id<"challenges"> }) => Promise<void>;
    })._handler;

    await expect(handler(createCtx(db, "clerk_3"), {
      challengeId: "challenge_1" as Id<"challenges">,
    })).rejects.toThrow("User not part of this challenge");
  });

  it("declineChallengeFromNotification rejects non-pending challenges", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
      userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" })
    );
    db.challenges.push(challengeDoc({ status: "accepted" }));
    db.notifications.push(notificationDoc());

    const handler = (declineChallengeFromNotification as unknown as {
      _handler: (
        ctx: unknown,
        args: { notificationId: Id<"notifications"> }
      ) => Promise<{ success: true }>;
    })._handler;

    await expect(handler(createCtx(db, "clerk_2"), {
      notificationId: "notification_1" as Id<"notifications">,
    })).rejects.toThrow("Challenge is no longer pending");
  });

  it("declineChallengeFromNotification rejects wrong users", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
      userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" }),
      userDoc({ _id: "user_3" as Id<"users">, clerkId: "clerk_3" })
    );
    db.challenges.push(challengeDoc());
    db.notifications.push(notificationDoc());

    const handler = (declineChallengeFromNotification as unknown as {
      _handler: (
        ctx: unknown,
        args: { notificationId: Id<"notifications"> }
      ) => Promise<{ success: true }>;
    })._handler;

    await expect(handler(createCtx(db, "clerk_1"), {
      notificationId: "notification_1" as Id<"notifications">,
    })).rejects.toThrow("Not authorized");

    await expect(handler(createCtx(db, "clerk_3"), {
      notificationId: "notification_1" as Id<"notifications">,
    })).rejects.toThrow("Not authorized");
  });

  it("stopDuel only patches active duels", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }),
      userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" })
    );
    db.duels.push(duelDoc({ status: "stopped" }));

    const handler = (stopDuel as unknown as {
      _handler: (ctx: unknown, args: { duelId: Id<"duels"> }) => Promise<void>;
    })._handler;
    const patchSpy = vi.spyOn(db, "patch");

    await handler(createCtx(db, "clerk_1"), {
      duelId: "duel_1" as Id<"duels">,
    });

    expect(patchSpy).not.toHaveBeenCalled();

    db.duels[0].status = "active";

    await handler(createCtx(db, "clerk_1"), {
      duelId: "duel_1" as Id<"duels">,
    });

    expect(patchSpy).toHaveBeenCalledTimes(1);
    expect(db.duels[0].status).toBe("stopped");
  });
});
