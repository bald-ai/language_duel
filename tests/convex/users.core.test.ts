import { describe, expect, it, vi } from "vitest";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { consumeCredits } from "@/convex/credits";
import { isUserOnline } from "@/convex/helpers/users";
import {
  getCurrentUser,
  searchUsers,
  syncUser,
  updateNickname,
  updatePresence,
} from "@/convex/users";
import {
  LLM_FIELD_REGEN_CREDITS,
  LLM_MONTHLY_CREDITS,
  TTS_GENERATION_COST,
  TTS_MONTHLY_GENERATIONS,
} from "@/lib/credits/constants";
import {
  createAuthCtx,
  createIdentityCtx,
  createIndexedQuery,
  insertRow,
  patchRow,
} from "./testUtils/inMemoryDb";
import { MAX_USERS_QUERY } from "@/convex/constants";
import { NICKNAME_ERRORS } from "@/lib/users/constants";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function callConvex(fn: any, ctx: unknown, args: Record<string, unknown> = {}) {
  return fn._handler(ctx, args);
}

type UserDoc = Pick<
  Doc<"users">,
  | "_id"
  | "_creationTime"
  | "clerkId"
  | "email"
  | "name"
  | "imageUrl"
  | "nickname"
  | "discriminator"
  | "llmCreditsRemaining"
  | "ttsGenerationsRemaining"
  | "creditsMonth"
  | "ttsProvider"
  | "lastSeenAt"
>;

type FriendDoc = Pick<Doc<"friends">, "_id" | "_creationTime" | "userId" | "friendId">;

type FriendRequestDoc = Pick<
  Doc<"friendRequests">,
  "_id" | "_creationTime" | "senderId" | "receiverId" | "status"
>;
type CreditTransactionDoc = Pick<
  Doc<"creditTransactions">,
  | "_id"
  | "_creationTime"
  | "userId"
  | "creditType"
  | "cost"
  | "creditsMonth"
  | "status"
  | "createdAt"
>;

type TableName = "users" | "friends" | "friendRequests" | "creditTransactions";

class InMemoryDb {
  public users: UserDoc[] = [];
  public friends: FriendDoc[] = [];
  public friendRequests: FriendRequestDoc[] = [];
  public creditTransactions: CreditTransactionDoc[] = [];
  private userIdCounter = 10;
  private creditTransactionCounter = 1;

  query(table: TableName) {
    if (table === "users") {
      return createIndexedQuery(this.users);
    }

    if (table === "friends") {
      return createIndexedQuery(this.friends);
    }

    if (table === "creditTransactions") {
      return createIndexedQuery(this.creditTransactions);
    }

    return createIndexedQuery(this.friendRequests);
  }

  async patch(id: Id<"users">, value: Partial<UserDoc>): Promise<void> {
    patchRow(this.users, id, value);
  }

  async insert(
    table: "users" | "creditTransactions",
    value:
      | Omit<UserDoc, "_id" | "_creationTime">
      | Omit<CreditTransactionDoc, "_id" | "_creationTime">
  ): Promise<Id<"users"> | Id<"creditTransactions">> {
    if (table === "creditTransactions") {
      const inserted = insertRow<CreditTransactionDoc>(
        this.creditTransactions,
        "creditTransaction",
        this.creditTransactionCounter,
        value
      );
      this.creditTransactionCounter = inserted.nextCounter;
      return inserted.id as Id<"creditTransactions">;
    }
    const inserted = insertRow<UserDoc>(this.users, "user", this.userIdCounter, value);
    this.userIdCounter = inserted.nextCounter;
    return inserted.id as Id<"users">;
  }
}

function currentMonthKey() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

function userDoc(overrides: Partial<UserDoc> = {}): UserDoc {
  return {
    _id: "user_1" as Id<"users">,
    _creationTime: Date.now(),
    clerkId: "clerk_1",
    email: "user1@example.com",
    nickname: "UserOne",
    discriminator: 1111,
    llmCreditsRemaining: 20,
    ttsGenerationsRemaining: 10,
    creditsMonth: currentMonthKey(),
    ...overrides,
  };
}

function friendDoc(overrides: Partial<FriendDoc> = {}): FriendDoc {
  return {
    _id: "friend_1" as Id<"friends">,
    _creationTime: Date.now(),
    userId: "user_1" as Id<"users">,
    friendId: "user_2" as Id<"users">,
    ...overrides,
  };
}

function requestDoc(overrides: Partial<FriendRequestDoc> = {}): FriendRequestDoc {
  return {
    _id: "request_1" as Id<"friendRequests">,
    _creationTime: Date.now(),
    senderId: "user_1" as Id<"users">,
    receiverId: "user_3" as Id<"users">,
    status: "pending",
    ...overrides,
  };
}

function createCtx(db: InMemoryDb, identitySubject: string | null) {
  return createAuthCtx(db, identitySubject);
}

function createTrustedIdentityCtx(
  db: InMemoryDb,
  identity: { subject: string; email?: string; name?: string; pictureUrl?: string } | null
) {
  return createIdentityCtx(db, identity as { subject: string } | null);
}

describe("users core handlers", () => {
  it("getCurrentUser returns null when unauthenticated", async () => {
    const db = new InMemoryDb();

    const result = await callConvex(getCurrentUser, createCtx(db, null), {});

    expect(result).toBeNull();
  });

  it("getCurrentUser normalizes stale credits and defaults TTS provider", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({ nickname: "Learner",
        _id: "user_1" as Id<"users">,
        clerkId: "clerk_1",
        creditsMonth: "2000-01",
        llmCreditsRemaining: 2,
        ttsGenerationsRemaining: 1,
        ttsProvider: undefined,
      })
    );

    const result = await callConvex(getCurrentUser, createCtx(db, "clerk_1"), {});

    expect(result.llmCreditsRemaining).toBe(LLM_MONTHLY_CREDITS);
    expect(result.ttsGenerationsRemaining).toBe(TTS_MONTHLY_GENERATIONS);
    expect(result.ttsProvider).toBe("resemble");
  });

  it("searchUsers matches nickname#discriminator format", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc({ nickname: "Learner", _id: "user_1" as Id<"users">, clerkId: "clerk_1" }));
    db.users.push(
      userDoc({ llmCreditsRemaining: 150, ttsGenerationsRemaining: 20, creditsMonth: "2026-09",
        _id: "user_2" as Id<"users">,
        clerkId: "clerk_2",
        email: "alex@example.com",
        nickname: "Alex",
        discriminator: 1234,
      })
    );

    const result = await callConvex(searchUsers, createCtx(db, "clerk_1"), { searchTerm: "Alex#1234" });

    expect(result.map((user: { _id: Id<"users"> }) => user._id)).toEqual(["user_2"]);
  });

  it("searchUsers finds an exact handle beyond the prefix-scan limit", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc());
    for (let index = 2; index <= MAX_USERS_QUERY + 1; index += 1) {
      db.users.push(userDoc({ _id: `user_${index}` as Id<"users">, clerkId: `clerk_${index}`, nickname: "Someone" }));
    }
    db.users.push(userDoc({ _id: "late_user" as Id<"users">, clerkId: "clerk_late", nickname: "Alex", discriminator: 1234 }));

    const result = await callConvex(searchUsers, createCtx(db, "clerk_1"), { searchTerm: "Alex#1234" });

    expect(result.map((user: { _id: Id<"users"> }) => user._id)).toEqual(["late_user"]);
  });

  it("searchUsers marks friend and pending states", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc({ nickname: "Learner", llmCreditsRemaining: 150, ttsGenerationsRemaining: 20, creditsMonth: "2026-09", _id: "user_1" as Id<"users">, clerkId: "clerk_1", email: "me@example.com" }));
    db.users.push(userDoc({ llmCreditsRemaining: 150, ttsGenerationsRemaining: 20, creditsMonth: "2026-09", _id: "user_2" as Id<"users">, clerkId: "clerk_2", email: "friend@example.com", nickname: "AlexFriend" }));
    db.users.push(userDoc({ llmCreditsRemaining: 150, ttsGenerationsRemaining: 20, creditsMonth: "2026-09", _id: "user_3" as Id<"users">, clerkId: "clerk_3", email: "sent@example.com", nickname: "AlexSent" }));
    db.users.push(userDoc({ llmCreditsRemaining: 150, ttsGenerationsRemaining: 20, creditsMonth: "2026-09", _id: "user_4" as Id<"users">, clerkId: "clerk_4", email: "received@example.com", nickname: "AlexReceived" }));

    db.friends.push(friendDoc({ userId: "user_1" as Id<"users">, friendId: "user_2" as Id<"users"> }));
    db.friendRequests.push(requestDoc({ senderId: "user_1" as Id<"users">, receiverId: "user_3" as Id<"users">, status: "pending" }));
    db.friendRequests.push(requestDoc({ _id: "request_2" as Id<"friendRequests">, senderId: "user_4" as Id<"users">, receiverId: "user_1" as Id<"users">, status: "pending" }));

    const result = await callConvex(searchUsers, createCtx(db, "clerk_1"), { searchTerm: "Alex" });
    const byId = new Map<Id<"users">, { _id: Id<"users">; isFriend?: boolean; isPending?: boolean }>(
      result.map((user: { _id: Id<"users">; isFriend?: boolean; isPending?: boolean }) => [user._id, user])
    );

    expect(byId.get("user_2" as Id<"users">)?.isFriend).toBe(true);
    expect(byId.get("user_2" as Id<"users">)?.isPending).toBe(false);
    expect(byId.get("user_3" as Id<"users">)?.isPending).toBe(true);
    expect(byId.get("user_4" as Id<"users">)?.isPending).toBe(true);
  });

  it("syncUser rejects unauthenticated and mismatched identity", async () => {
    const db = new InMemoryDb();
    const callSync = (identity: string | null, args: { clerkId: string }) =>
      callConvex(syncUser, createCtx(db, identity), args);

    await expect(
      callSync(null, { clerkId: "clerk_1" })
    ).rejects.toThrow("Unauthorized");

    await expect(
      callSync("clerk_other", { clerkId: "clerk_1" })
    ).rejects.toThrow("Cannot sync user for another identity");
  });

  it("syncUser creates new users from trusted auth identity", async () => {
    const db = new InMemoryDb();

    const id = await callConvex(
      syncUser,
      createTrustedIdentityCtx(db, {
        subject: "clerk_1",
        email: "trusted@example.com",
        name: "Trusted Person",
        pictureUrl: "https://trusted.example.com/avatar.png",
      }),
      {
        clerkId: "clerk_1",
      }
    );

    const created = db.users.find((user) => user._id === id);
    expect(created).toMatchObject({
      clerkId: "clerk_1",
      email: "trusted@example.com",
      name: "Trusted Person",
      imageUrl: "https://trusted.example.com/avatar.png",
      nickname: "TrustedPerson",
    });
  });

  it("syncUser rejects new users when trusted auth identity has no email", async () => {
    const db = new InMemoryDb();

    await expect(
      callConvex(
        syncUser,
        createTrustedIdentityCtx(db, { subject: "clerk_1", name: "No Email" }),
        { clerkId: "clerk_1" }
      )
    ).rejects.toThrow("Authenticated identity is missing an email");
  });

  it("syncUser existing user does not backfill nickname/discriminator", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({
        _id: "user_1" as Id<"users">,
        clerkId: "clerk_1",
        nickname: undefined,
        discriminator: undefined,
      })
    );

    const id = await callConvex(syncUser, createCtx(db, "clerk_1"), {
      clerkId: "clerk_1",
      email: "u@example.com",
      name: "John__",
    });

    const updated = db.users.find((user) => user._id === id);
    expect(id).toBe("user_1");
    expect(updated?.nickname).toBeUndefined();
    expect(updated?.discriminator).toBeUndefined();
  });

  it("syncUser existing user resets monthly credits when needed", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({ nickname: "Learner",
        _id: "user_1" as Id<"users">,
        clerkId: "clerk_1",
        creditsMonth: "2000-01",
        llmCreditsRemaining: 7,
        ttsGenerationsRemaining: 8,
      })
    );

    await callConvex(syncUser, createCtx(db, "clerk_1"), {
      clerkId: "clerk_1",
      email: "u@example.com",
      name: "Jane",
    });

    const updated = db.users[0];
    expect(updated?.llmCreditsRemaining).toBe(LLM_MONTHLY_CREDITS);
    expect(updated?.ttsGenerationsRemaining).toBe(TTS_MONTHLY_GENERATIONS);
    expect(updated?.creditsMonth).toBe(currentMonthKey());
  });

  it("updateNickname rejects invalid nicknames", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc({ nickname: "Learner", _id: "user_1" as Id<"users">, clerkId: "clerk_1" }));

    await expect(
      callConvex(updateNickname, createCtx(db, "clerk_1"), { nickname: "bad space" })
    ).rejects.toThrow(NICKNAME_ERRORS.INVALID_CHARS);

    await expect(
      callConvex(updateNickname, createCtx(db, "clerk_1"), { nickname: "ab" })
    ).rejects.toThrow(NICKNAME_ERRORS.TOO_SHORT);
  });

  it("updateNickname sets nickname and generates valid discriminator for new nicknames", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc({ nickname: "Learner", _id: "user_1" as Id<"users">, clerkId: "clerk_1" }));

    const result = await callConvex(updateNickname, createCtx(db, "clerk_1"), { nickname: "ValidName" });

    expect(result.nickname).toBe("ValidName");
    expect(result.discriminator).toBeGreaterThanOrEqual(1000);
    expect(result.discriminator).toBeLessThanOrEqual(9999);
    expect(Number.isInteger(result.discriminator)).toBe(true);
    expect(db.users[0]?.nickname).toBe("ValidName");
  });

  it("updateNickname keeps discriminator unchanged when nickname is unchanged", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({
        _id: "user_1" as Id<"users">,
        clerkId: "clerk_1",
        nickname: "SameName",
        discriminator: 2468,
      })
    );

    const result = await callConvex(updateNickname, createCtx(db, "clerk_1"), { nickname: "  SameName  " });

    expect(result).toEqual({ nickname: "SameName", discriminator: 2468 });
    expect(db.users[0]?.nickname).toBe("SameName");
    expect(db.users[0]?.discriminator).toBe(2468);
  });

  it("consumeCredits rejects invalid costs and decrements balances on success", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({ nickname: "Learner",
        _id: "user_1" as Id<"users">,
        clerkId: "clerk_1",
        llmCreditsRemaining: 10,
        ttsGenerationsRemaining: 3,
      })
    );

    const callConsume = (args: { creditType: "llm" | "tts"; cost: number }) =>
      callConvex(consumeCredits, createCtx(db, "clerk_1"), args);

    await expect(callConsume({ creditType: "llm", cost: 0 })).rejects.toThrow("Invalid credit cost");
    await expect(callConsume({ creditType: "tts", cost: TTS_GENERATION_COST + 1 })).rejects.toThrow("Invalid TTS credit cost");
    await expect(callConsume({ creditType: "llm", cost: 2 })).rejects.toThrow("Invalid LLM credit cost");

    const llmResult = await callConsume({ creditType: "llm", cost: LLM_FIELD_REGEN_CREDITS });
    expect(llmResult.llmCreditsRemaining).toBe(9);
    expect(llmResult.ttsGenerationsRemaining).toBe(3);

    const ttsResult = await callConsume({ creditType: "tts", cost: TTS_GENERATION_COST });
    expect(ttsResult.llmCreditsRemaining).toBe(9);
    expect(ttsResult.ttsGenerationsRemaining).toBe(2);
  });

  it("isUserOnline and updatePresence handle edge cases", async () => {
    expect(isUserOnline(undefined)).toBe(false);
    expect(isUserOnline(Date.now() - 60_000)).toBe(true);
    expect(isUserOnline(Date.now() - 10 * 60_000)).toBe(false);

    const db = new InMemoryDb();
    await expect(
      callConvex(updatePresence, createCtx(db, null), {})
    ).resolves.toBeUndefined();

    db.users.push(userDoc({ nickname: "Learner", _id: "user_1" as Id<"users">, clerkId: "clerk_1", lastSeenAt: undefined }));

    const before = Date.now();
    await callConvex(updatePresence, createCtx(db, "clerk_1"), {});
    const after = Date.now();

    expect((db.users[0]?.lastSeenAt ?? 0) >= before).toBe(true);
    expect((db.users[0]?.lastSeenAt ?? 0) <= after).toBe(true);
  });
});

it.each([
  [undefined, "NewPlayer"],
  ["!!!", "NewPlayer"],
  ["Ab", "NewPlayer"],
  ["Alpha_Name-123", "Alpha_Name123"],
  ["abcdefghijklmnopqrstuvwxyz", "abcdefghijklmnopqrst"],
])("creates a valid nickname from identity name %s", async (name, nickname) => {
  const db = new InMemoryDb();
  const id = await callConvex(syncUser, createTrustedIdentityCtx(db, { subject: "clerk_1", email: "trusted@example.com", name }), { clerkId: "clerk_1" });
  expect(db.users.find(user => user._id === id)?.nickname).toBe(nickname);
});


describe("nickname discriminator allocation", () => {
  it("retries random collisions before assigning an unused discriminator", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc({ nickname: "Original" }), userDoc({ _id: "collision" as Id<"users">, clerkId: "collision", nickname: "Chosen", discriminator: 1000 }));
    const random = vi.spyOn(Math, "random").mockReturnValueOnce(0).mockReturnValue(0.5);
    try {
      await expect(callConvex(updateNickname, createCtx(db, "clerk_1"), { nickname: "Chosen" })).resolves.toEqual({ nickname: "Chosen", discriminator: 5500 });
      expect(random).toHaveBeenCalledTimes(2);
      expect(db.users[0]).toMatchObject({ nickname: "Chosen", discriminator: 5500 });
    } finally { random.mockRestore(); }
  });
  it("finds the first available discriminator after random attempts are exhausted", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc({ nickname: "Original" }), userDoc({ _id: "collision" as Id<"users">, clerkId: "collision", nickname: "Chosen", discriminator: 1000 }));
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      await expect(callConvex(updateNickname, createCtx(db, "clerk_1"), { nickname: "Chosen" })).resolves.toEqual({ nickname: "Chosen", discriminator: 1001 });
      expect(random).toHaveBeenCalledTimes(9000);
    } finally { random.mockRestore(); }
  });
  it("reports exhaustion without changing the current nickname", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc({ nickname: "Original", discriminator: 1234 }), ...Array.from({ length: 9000 }, (_, i) => userDoc({ _id: `taken_${i}` as Id<"users">, clerkId: `taken_${i}`, nickname: "Chosen", discriminator: 1000 + i })));
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      await expect(callConvex(updateNickname, createCtx(db, "clerk_1"), { nickname: "Chosen" })).rejects.toThrow("No available discriminators");
      expect(db.users[0]).toMatchObject({ nickname: "Original", discriminator: 1234 });
    } finally { random.mockRestore(); }
  });
});
