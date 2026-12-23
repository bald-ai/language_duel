import { afterEach, describe, expect, it, vi } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import { acquireTtsGenerationLock, releaseTtsGenerationLock } from "@/convex/ttsGenerationLocks";
import { patchRow } from "./testUtils/inMemoryDb";

type UserDoc = {
  _id: Id<"users">;
  _creationTime: number;
  clerkId: string;
  email: string;
  ttsGenerationLockToken?: string;
  ttsGenerationLockExpiresAt?: number;
};

class InMemoryDb {
  public users: UserDoc[] = [];

  async get(id: Id<"users">): Promise<UserDoc | null> {
    return this.users.find((user) => user._id === id) ?? null;
  }

  async patch(id: Id<"users">, value: Partial<UserDoc>): Promise<void> {
    patchRow(this.users, id, value as Record<string, unknown>);
  }
}


describe("TTS generation lock", () => {
  afterEach(() => vi.useRealTimers());

  const LOCK_MS = 10 * 60 * 1000;
  const acquire = (acquireTtsGenerationLock as unknown as { _handler: (ctx: unknown, args: { userId: Id<"users">; token: string }) => Promise<{ expiresAt: number }> })._handler;
  const release = (releaseTtsGenerationLock as unknown as { _handler: (ctx: unknown, args: { userId: Id<"users">; token: string }) => Promise<{ released: boolean }> })._handler;
  const userId = "lease_user" as Id<"users">;

  function setup(lock: { token: string; remainingMs: number } | null = null) {
    vi.useFakeTimers();
    vi.setSystemTime(2_000_000_000_000);
    const db = new InMemoryDb();
    db.users.push({
      _id: userId,
      _creationTime: 1,
      clerkId: "clerk",
      email: "user@example.test",
      ...(lock && {
        ttsGenerationLockToken: lock.token,
        ttsGenerationLockExpiresAt: Date.now() + lock.remainingMs,
      }),
    });
    return db;
  }

  it.each([
    ["no lock exists", null],
    ["the previous lock has just expired", { token: "old", remainingMs: 0 }],
    ["the same run renews its own lock", { token: "lease", remainingMs: 1_000 }],
  ] as const)("grants a ten minute lock when %s", async (_case, lock) => {
    const db = setup(lock);

    await expect(acquire({ db }, { userId, token: "lease" })).resolves.toEqual({
      expiresAt: Date.now() + LOCK_MS,
    });
    expect(db.users[0]).toMatchObject({
      ttsGenerationLockToken: "lease",
      ttsGenerationLockExpiresAt: Date.now() + LOCK_MS,
    });
  });

  it("rejects a second run while a lock is active", async () => {
    const db = setup({ token: "active", remainingMs: 1 });

    await expect(acquire({ db }, { userId, token: "other" })).rejects.toThrow(
      "TTS generation is already running for this user"
    );
    expect(db.users[0].ttsGenerationLockToken).toBe("active");
  });

  it("releases only when the token matches", async () => {
    const db = setup({ token: "active", remainingMs: 60_000 });

    await expect(release({ db }, { userId, token: "wrong" })).resolves.toEqual({ released: false });
    expect(db.users[0].ttsGenerationLockToken).toBe("active");

    await expect(release({ db }, { userId, token: "active" })).resolves.toEqual({ released: true });
    expect(db.users[0].ttsGenerationLockToken).toBeUndefined();
    expect(db.users[0].ttsGenerationLockExpiresAt).toBeUndefined();
  });

  it("rejects acquisition for a deleted user but safely reports an absent release", async () => {
    const db = setup();
    db.users.length = 0;
    await expect(acquire({ db }, { userId, token: "lease" })).rejects.toThrow("User not found");
    await expect(release({ db }, { userId, token: "lease" })).resolves.toEqual({ released: false });
  });
});
