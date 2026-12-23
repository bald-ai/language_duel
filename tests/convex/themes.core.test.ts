import { describe, expect, it, vi } from "vitest";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  applyGeneratedThemeTts,
  createTheme,
  deleteTheme,
  toggleThemeArchive,
  updateTheme,
  updateThemeFriendsCanEdit,
  updateThemeVisibility,
} from "@/convex/themes";
import { getCurrentMonthKey } from "@/convex/credits";
import { SENTENCE_HINT_REFRESH_CREDITS } from "@/lib/credits/constants";
import {
  createAuthCtx,
  createIndexedQuery,
  insertRow,
  patchRow,
} from "./testUtils/inMemoryDb";
import { themeSentence, themeWord } from "@/tests/testUtils/languageFixtures";
import type { ThemeSentenceRound, ThemeWord } from "@/lib/themes/languageVersions";
import type { WordEntry } from "@/lib/types";

type UserDoc = Pick<
  Doc<"users">,
  | "_id"
  | "_creationTime"
  | "clerkId"
  | "email"
  | "archivedThemeIds"
  | "creditsMonth"
  | "llmCreditsRemaining"
  | "ttsGenerationsRemaining"
>;

type WordThemeDocBranch = Extract<Doc<"themes">, { contentType: "word" }>;
type ThemeDoc = Pick<
  WordThemeDocBranch,
  "_id" | "_creationTime" | "name" | "description" | "contentType" | "wordType" | "createdAt" | "ownerId" | "visibility" | "friendsCanEdit"
> & {
  words: ThemeWord[];
};

type WeeklyGoalDoc = Pick<
  Doc<"weeklyGoals">,
  "_id" | "_creationTime" | "creatorId" | "partnerId" | "themes" | "status"
>;

type WordSnapshotDocBranch = Extract<
  Doc<"weeklyGoalThemeSnapshots">,
  { contentType: "word" }
>;
type WeeklyGoalThemeSnapshotDoc = Pick<
  WordSnapshotDocBranch,
  | "_id"
  | "_creationTime"
  | "weeklyGoalId"
  | "originalThemeId"
  | "order"
  | "name"
  | "description"
  | "contentType"
  | "wordType"
  | "words"
  | "lockedAt"
  | "createdAt"
>;

type FriendDoc = {
  _id: string;
  _creationTime: number;
  userId: Id<"users">;
  friendId: Id<"users">;
  createdAt: number;
};

class InMemoryDb {
  private themeCounter = 10;
  public users: UserDoc[] = [];
  public themes: ThemeDoc[] = [];
  public weeklyGoals: WeeklyGoalDoc[] = [];
  public weeklyGoalThemeSnapshots: WeeklyGoalThemeSnapshotDoc[] = [];
  public friends: FriendDoc[] = [];

  query(table: "users" | "themes" | "weeklyGoals" | "weeklyGoalThemeSnapshots" | "friends") {
    switch (table) {
      case "users":
        return createIndexedQuery(this.users);
      case "themes":
        return createIndexedQuery(this.themes);
      case "weeklyGoals":
        return createIndexedQuery(this.weeklyGoals);
      case "weeklyGoalThemeSnapshots":
        return createIndexedQuery(this.weeklyGoalThemeSnapshots);
      case "friends":
        return createIndexedQuery(this.friends);
    }
  }

  async get(id: Id<"themes"> | Id<"users"> | Id<"weeklyGoals"> | Id<"weeklyGoalThemeSnapshots">) {
    return (
      this.themes.find((theme) => theme._id === id) ??
      this.users.find((user) => user._id === id) ??
      this.weeklyGoals.find((goal) => goal._id === id) ??
      this.weeklyGoalThemeSnapshots.find((snapshot) => snapshot._id === id) ??
      null
    );
  }

  async patch(id: Id<"themes"> | Id<"users">, value: Record<string, unknown>): Promise<void> {
    if (String(id).startsWith("theme_")) {
      patchRow(this.themes, id, value);
      return;
    }

    patchRow(this.users, id, value);
  }

  async delete(id: Id<"themes"> | Id<"weeklyGoalThemeSnapshots">): Promise<void> {
    if (String(id).startsWith("theme_")) {
      const index = this.themes.findIndex((theme) => theme._id === id);
      if (index >= 0) {
        this.themes.splice(index, 1);
      }
      return;
    }

    const index = this.weeklyGoalThemeSnapshots.findIndex((snapshot) => snapshot._id === id);
    if (index >= 0) {
      this.weeklyGoalThemeSnapshots.splice(index, 1);
    }
  }

  async insert(_table: "themes", value: Record<string, unknown>): Promise<Id<"themes">> {
    const { id, nextCounter } = insertRow(this.themes, "theme", this.themeCounter, value);
    this.themeCounter = nextCounter;
    return id as Id<"themes">;
  }
}

class InMemoryStorage {
  public deleteCalls: Id<"_storage">[] = [];
  constructor(private readonly shouldThrow = false) {}

  async delete(id: Id<"_storage">): Promise<void> {
    this.deleteCalls.push(id);
    if (this.shouldThrow) {
      throw new Error("delete failed");
    }
  }
}

function createCtx(db: InMemoryDb, identitySubject = "clerk_owner", storage?: InMemoryStorage) {
  return createAuthCtx(db, identitySubject, { storage });
}

function userDoc(overrides: Partial<UserDoc> = {}): UserDoc {
  return { llmCreditsRemaining: 150, ttsGenerationsRemaining: 20, creditsMonth: "2026-09",
    _id: "user_1" as Id<"users">,
    _creationTime: Date.now(),
    clerkId: "clerk_owner",
    email: "owner@example.com",
    archivedThemeIds: [],
    ...overrides,
  };
}

function themeDoc(overrides: Partial<ThemeDoc> = {}): ThemeDoc {
  return {
    _id: "theme_1" as Id<"themes">,
    _creationTime: Date.now(),
    name: "ANIMALS",
    description: "Animals",
    contentType: "word",
    wordType: "nouns",
    words: [
      themeWord({
        word: "cat",
        answer: "kocka",
        wrongAnswers: ["strom", "auto", "more", "decoy1", "decoy2", "decoy3"],
      }),
    ],
    createdAt: Date.now(),
    ownerId: "user_1" as Id<"users">,
    visibility: "private",
    friendsCanEdit: false,
    ...overrides,
  };
}

function weeklyGoalDoc(overrides: Partial<WeeklyGoalDoc> = {}): WeeklyGoalDoc {
  return {
    _id: "goal_1" as Id<"weeklyGoals">,
    _creationTime: Date.now(),
    creatorId: "user_1" as Id<"users">,
    partnerId: "user_2" as Id<"users">,
    themes: [
      {
        themeId: "theme_1" as Id<"themes">,
        themeName: "ANIMALS",
        creatorCompleted: false,
        partnerCompleted: false,
      },
    ],
    status: "draft",
    ...overrides,
  };
}

function snapshotDoc(
  overrides: Partial<WeeklyGoalThemeSnapshotDoc> = {}
): WeeklyGoalThemeSnapshotDoc {
  return {
    _id: "snapshot_1" as Id<"weeklyGoalThemeSnapshots">,
    _creationTime: Date.now(),
    weeklyGoalId: "goal_1" as Id<"weeklyGoals">,
    originalThemeId: "theme_1" as Id<"themes">,
    order: 0,
    name: "ANIMALS",
    description: "Animals",
    contentType: "word",
    wordType: "nouns",
    words: [
      themeWord({
        word: "cat",
        answer: "kocka",
        wrongAnswers: ["strom", "auto", "more", "decoy1", "decoy2", "decoy3"],
        ttsStorageId: "storage_1" as Id<"_storage">,
      }),
    ],
    lockedAt: Date.now(),
    createdAt: Date.now(),
    ...overrides,
  };
}

describe("themes core handlers", () => {
  it("createTheme rejects empty words", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc());

    const handler = (createTheme as unknown as {
      _handler: (
        ctx: unknown,
        args: {
          name: string;
          description: string;
          contentType: "word" | "sentence";
          words: ThemeWord[];
          wordType?: WordThemeDocBranch["wordType"];
        }
      ) => Promise<Id<"themes">>;
    })._handler;

    await expect(
      handler(createCtx(db), {
        name: "Empty",
        description: "No words",
        contentType: "word",
        words: [],
      })
    ).rejects.toThrow("Theme must contain 1-40 words");

    expect(db.themes).toHaveLength(0);
  });

  it("updateTheme rejects empty words", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc());
    db.themes.push(themeDoc());

    const handler = (updateTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes">; language?: "es"; words?: WordEntry[] }) => Promise<ThemeDoc | null>;
    })._handler;

    await expect(
      handler(createCtx(db), {
        themeId: "theme_1" as Id<"themes">, language: "es",
        words: [],
      })
    ).rejects.toThrow("Theme must contain 1-40 words");

    expect(db.themes[0]?.words).toHaveLength(1);
  });

  it("updateTheme throws when theme is missing", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_owner" }));

    const handler = (updateTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes">; language?: "es"; name?: string; words?: WordEntry[] }) => Promise<ThemeDoc | null>;
    })._handler;

    await expect(
      handler(createCtx(db), { themeId: "theme_missing" as Id<"themes">, name: "X" })
    ).rejects.toThrow("Theme not found");
  });

  it("updateTheme rejects non-owner when friends cannot edit", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_non_owner" }));
    db.themes.push(themeDoc({ ownerId: "user_1" as Id<"users">, visibility: "shared", friendsCanEdit: false }));

    const handler = (updateTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes">; language?: "es"; name?: string; words?: WordEntry[] }) => Promise<ThemeDoc | null>;
    })._handler;

    await expect(
      handler(createCtx(db, "clerk_non_owner"), {
        themeId: "theme_1" as Id<"themes">,
        name: "UPDATED",
      })
    ).rejects.toThrow("You don't have permission to edit this theme");
  });

  it("updateTheme allows non-owner edit when shared, friendsCanEdit=true, and users are friends", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_non_owner" }));
    db.themes.push(themeDoc({ ownerId: "user_1" as Id<"users">, visibility: "shared", friendsCanEdit: true }));
    db.friends.push({
      _id: "friend_1",
      _creationTime: Date.now(),
      userId: "user_1" as Id<"users">,
      friendId: "user_2" as Id<"users">,
      createdAt: Date.now(),
    });

    const handler = (updateTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes">; language?: "es"; name?: string; words?: WordEntry[] }) => Promise<ThemeDoc | null>;
    })._handler;

    const result = await handler(createCtx(db, "clerk_non_owner"), {
      themeId: "theme_1" as Id<"themes">,
      name: "UPDATED",
    });

    expect(result?.name).toBe("UPDATED");
  });

  it("updateTheme rejects non-owner when shared and friendsCanEdit=true but users are NOT friends", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_non_owner" }));
    db.themes.push(themeDoc({ ownerId: "user_1" as Id<"users">, visibility: "shared", friendsCanEdit: true }));

    const handler = (updateTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes">; language?: "es"; name?: string; words?: WordEntry[] }) => Promise<ThemeDoc | null>;
    })._handler;

    await expect(
      handler(createCtx(db, "clerk_non_owner"), {
        themeId: "theme_1" as Id<"themes">,
        name: "UPDATED",
      })
    ).rejects.toThrow("You don't have permission to edit this theme");
  });

  it("updateTheme normalizes theme name", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc());
    db.themes.push(themeDoc());

    const handler = (updateTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes">; language?: "es"; name?: string; words?: WordEntry[] }) => Promise<ThemeDoc | null>;
    })._handler;

    const result = await handler(createCtx(db), {
      themeId: "theme_1" as Id<"themes">,
      name: "  mixed Case ",
    });

    expect(result?.name).toBe("MIXED CASE");
  });

  it("updateTheme rejects duplicate words in payload", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc());
    db.themes.push(themeDoc());

    const handler = (updateTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes">; language?: "es"; name?: string; words?: WordEntry[] }) => Promise<ThemeDoc | null>;
    })._handler;

    await expect(
      handler(createCtx(db), {
        themeId: "theme_1" as Id<"themes">, language: "es",
        words: [
          {
            word: "cat",
            answer: "kocka",
            wrongAnswers: ["strom", "auto", "more", "decoy1", "decoy2", "decoy3"],
          },
          {
            word: " CAT ",
            answer: "macka",
            wrongAnswers: ["dom", "most", "pole", "decoy1", "decoy2", "decoy3"],
          },
        ],
      })
    ).rejects.toThrow(/duplicates after normalization/);
  });

  it("updateTheme placeholders sentence meanings and schedules refresh when English changes", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc());
    db.themes.push({
      _id: "theme_1" as Id<"themes">,
      _creationTime: Date.now(),
      name: "SENTENCES",
      description: "Sentences",
      contentType: "sentence",
      sentenceRounds: [
        themeSentence({
          englishPrompt: "The cat sleeps",
          targetSentence: "El gato duerme",
          wordMeanings: ["the", "cat", "sleeps"],
          freeWordPositions: [1],
          distractors: ["come", "corre", "salta"],
        }),
      ],
      createdAt: Date.now(),
      ownerId: "user_1" as Id<"users">,
      visibility: "private",
      friendsCanEdit: false,
    } as unknown as ThemeDoc);

    const scheduler = { runAfter: vi.fn().mockResolvedValue(undefined) };
    const handler = (updateTheme as unknown as {
      _handler: (
        ctx: unknown,
        args: {
          themeId: Id<"themes">; language?: "es";
          sentenceRounds?: Array<{
            englishPrompt: string;
            targetSentence: string;
            wordMeanings?: string[];
            freeWordPositions?: number[];
            distractors: string[];
          }>;
        }
      ) => Promise<unknown>;
    })._handler;

    await handler(createAuthCtx(db, "clerk_owner", { scheduler }), {
      themeId: "theme_1" as Id<"themes">, language: "es",
      sentenceRounds: [
        {
          englishPrompt: "The cat is sleeping",
          targetSentence: "El gato duerme",
          wordMeanings: ["stale", "client", "meanings"],
          freeWordPositions: [1],
          distractors: ["come", "corre", "salta"],
        },
      ],
    });

    const sentenceRounds = (db.themes[0] as unknown as {
      sentenceRounds: ThemeSentenceRound[];
    }).sentenceRounds;
    expect(sentenceRounds[0]?.versions.es?.wordMeanings).toEqual([
      "placeholder",
      "placeholder",
      "placeholder",
    ]);
    expect(sentenceRounds[0]?.versions.es?.freeWordPositions).toEqual([1]);
    expect(scheduler.runAfter).toHaveBeenCalledWith(
      0,
      expect.anything(),
      {
        themeId: "theme_1",
        language: "es",
        rounds: [
          {
            roundIndex: 0,
            englishPrompt: "The cat is sleeping",
            targetSentence: "El gato duerme",
          },
        ],
      }
    );
  });

  it("updateTheme skips the word-meaning refresh when the owner is out of LLM credits", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({ creditsMonth: getCurrentMonthKey(), llmCreditsRemaining: 1, ttsGenerationsRemaining: 5 })
    );
    db.themes.push({
      _id: "theme_1" as Id<"themes">,
      _creationTime: Date.now(),
      name: "SENTENCES",
      description: "Sentences",
      contentType: "sentence",
      sentenceRounds: [
        themeSentence({
          englishPrompt: "The cat sleeps",
          targetSentence: "El gato duerme",
          wordMeanings: ["the", "cat", "sleeps"],
          freeWordPositions: [1],
          distractors: ["come", "corre", "salta"],
        }),
      ],
      createdAt: Date.now(),
      ownerId: "user_1" as Id<"users">,
      visibility: "private",
      friendsCanEdit: false,
    } as unknown as ThemeDoc);

    const scheduler = { runAfter: vi.fn().mockResolvedValue(undefined) };
    const handler = (updateTheme as unknown as {
      _handler: (
        ctx: unknown,
        args: {
          themeId: Id<"themes">; language?: "es";
          sentenceRounds?: Array<{
            englishPrompt: string;
            targetSentence: string;
            wordMeanings?: string[];
            freeWordPositions?: number[];
            distractors: string[];
          }>;
        }
      ) => Promise<unknown>;
    })._handler;

    await handler(createAuthCtx(db, "clerk_owner", { scheduler }), {
      themeId: "theme_1" as Id<"themes">, language: "es",
      sentenceRounds: [
        {
          englishPrompt: "The cat is sleeping",
          targetSentence: "El gato duerme",
          wordMeanings: ["stale", "client", "meanings"],
          freeWordPositions: [1],
          distractors: ["come", "corre", "salta"],
        },
      ],
    });

    // Save still succeeds (placeholders written), but no AI refresh is scheduled
    // and no LLM credits are spent because the refresh cost can't be afforded.
    const sentenceRounds = (db.themes[0] as unknown as {
      sentenceRounds: ThemeSentenceRound[];
    }).sentenceRounds;
    expect(sentenceRounds[0]?.versions.es?.wordMeanings).toEqual([
      "placeholder",
      "placeholder",
      "placeholder",
    ]);
    expect(scheduler.runAfter).not.toHaveBeenCalled();
    expect(db.users[0]?.llmCreditsRemaining).toBeLessThan(SENTENCE_HINT_REFRESH_CREDITS);
  });

  it("updateTheme keeps existing ttsStorageId when word+answer are unchanged", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc());
    db.themes.push(
      themeDoc({
        words: [
          themeWord({
            word: "cat",
            answer: "kocka",
            wrongAnswers: ["strom", "auto", "more", "decoy1", "decoy2", "decoy3"],
            ttsStorageId: "storage_1" as Id<"_storage">,
          }),
        ],
      })
    );

    const storage = new InMemoryStorage();
    const handler = (updateTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes">; language?: "es"; words?: WordEntry[] }) => Promise<ThemeDoc | null>;
    })._handler;

    const result = await handler(createCtx(db, "clerk_owner", storage), {
      themeId: "theme_1" as Id<"themes">, language: "es",
      words: [
        {
          word: "cat",
          answer: "kocka",
          wrongAnswers: ["strom", "dom", "most", "decoy1", "decoy2", "decoy3"],
        },
      ],
    });

    expect(result?.words[0]?.versions.es?.ttsStorageId).toBe("storage_1");
    expect(storage.deleteCalls).toHaveLength(0);
  });

  it("updateTheme deletes stale tts storage ids when words change", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc());
    db.themes.push(
      themeDoc({
        words: [
          themeWord({
            word: "cat",
            answer: "kocka",
            wrongAnswers: ["strom", "auto", "more", "decoy1", "decoy2", "decoy3"],
            ttsStorageId: "storage_1" as Id<"_storage">,
          }),
          themeWord({
            word: "dog",
            answer: "pes",
            wrongAnswers: ["mesto", "kniha", "pole", "decoy1", "decoy2", "decoy3"],
            ttsStorageId: "storage_2" as Id<"_storage">,
          }),
        ],
      })
    );

    const storage = new InMemoryStorage();
    const handler = (updateTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes">; language?: "es"; words?: WordEntry[]; removedPrompts?: string[] }) => Promise<ThemeDoc | null>;
    })._handler;

    await handler(createCtx(db, "clerk_owner", storage), {
      themeId: "theme_1" as Id<"themes">, language: "es",
      words: [
        {
          word: "bird",
          answer: "vtak",
          wrongAnswers: ["rieka", "hora", "cesta", "decoy1", "decoy2", "decoy3"],
        },
      ],
      removedPrompts: ["cat", "dog"],
    });

    expect(storage.deleteCalls).toContain("storage_1" as Id<"_storage">);
    expect(storage.deleteCalls).toContain("storage_2" as Id<"_storage">);
  });

  it("updateTheme keeps stale tts files that are still referenced by a goal snapshot", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc());
    db.themes.push(
      themeDoc({
        words: [
          themeWord({
            word: "cat",
            answer: "kocka",
            wrongAnswers: ["strom", "auto", "more", "decoy1", "decoy2", "decoy3"],
            ttsStorageId: "storage_1" as Id<"_storage">,
          }),
        ],
      })
    );
    db.weeklyGoalThemeSnapshots.push(snapshotDoc());

    const storage = new InMemoryStorage();
    const handler = (updateTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes">; language?: "es"; words?: WordEntry[] }) => Promise<ThemeDoc | null>;
    })._handler;

    await handler(createCtx(db, "clerk_owner", storage), {
      themeId: "theme_1" as Id<"themes">, language: "es",
      words: [
        {
          word: "bird",
          answer: "vtak",
          wrongAnswers: ["rieka", "hora", "cesta", "decoy1", "decoy2", "decoy3"],
        },
      ],
    });

    expect(storage.deleteCalls).toEqual([]);
  });

  it("updateTheme continues when stale file deletion fails", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc());
    db.themes.push(
      themeDoc({
        words: [
          themeWord({
            word: "cat",
            answer: "kocka",
            wrongAnswers: ["strom", "auto", "more", "decoy1", "decoy2", "decoy3"],
            ttsStorageId: "storage_1" as Id<"_storage">,
          }),
        ],
      })
    );

    const storage = new InMemoryStorage(true);

    const handler = (updateTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes">; language?: "es"; words?: WordEntry[] }) => Promise<ThemeDoc | null>;
    })._handler;

    const result = await handler(createCtx(db, "clerk_owner", storage), {
      themeId: "theme_1" as Id<"themes">, language: "es",
      words: [
        {
          word: "bird",
          answer: "vtak",
          wrongAnswers: ["rieka", "hora", "cesta", "decoy1", "decoy2", "decoy3"],
        },
      ],
    });

    expect(result?.words[0]?.word).toBe("bird");
  });

  it("updateThemeVisibility allows owner and rejects non-owner", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_owner" }));
    db.users.push(userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_other" }));
    db.themes.push(themeDoc({ ownerId: "user_1" as Id<"users">, visibility: "private" }));

    const handler = (updateThemeVisibility as unknown as {
      _handler: (
        ctx: unknown,
        args: { themeId: Id<"themes">; visibility: "private" | "shared" }
      ) => Promise<ThemeDoc | null>;
    })._handler;

    const result = await handler(createCtx(db, "clerk_owner"), {
      themeId: "theme_1" as Id<"themes">,
      visibility: "shared",
    });
    expect(result?.visibility).toBe("shared");

    await expect(
      handler(createCtx(db, "clerk_other"), {
        themeId: "theme_1" as Id<"themes">,
        visibility: "private",
      })
    ).rejects.toThrow("You can only change visibility of your own themes");
  });

  it("updateThemeFriendsCanEdit allows owner and rejects non-owner", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_owner" }));
    db.users.push(userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_other" }));
    db.themes.push(themeDoc({ ownerId: "user_1" as Id<"users">, friendsCanEdit: false }));

    const handler = (updateThemeFriendsCanEdit as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes">; friendsCanEdit: boolean }) => Promise<ThemeDoc | null>;
    })._handler;

    const result = await handler(createCtx(db, "clerk_owner"), {
      themeId: "theme_1" as Id<"themes">,
      friendsCanEdit: true,
    });
    expect(result?.friendsCanEdit).toBe(true);

    await expect(
      handler(createCtx(db, "clerk_other"), {
        themeId: "theme_1" as Id<"themes">,
        friendsCanEdit: false,
      })
    ).rejects.toThrow("You can only change edit permissions of your own themes");
  });

  it("deleteTheme blocks deletion when the theme is part of a draft goal", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc());
    db.themes.push(themeDoc());
    db.weeklyGoals.push(weeklyGoalDoc());

    const handler = (deleteTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes"> }) => Promise<void>;
    })._handler;

    await expect(
      handler(createCtx(db, "clerk_owner"), {
        themeId: "theme_1" as Id<"themes">,
      })
    ).rejects.toThrow("draft goal");
  });

  it("deleteTheme ignores unrelated draft goals and only checks the owner's own goals", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc());
    db.themes.push(themeDoc());
    db.weeklyGoals.push(
      weeklyGoalDoc({
        _id: "goal_other" as Id<"weeklyGoals">,
        creatorId: "user_3" as Id<"users">,
        partnerId: "user_4" as Id<"users">,
      })
    );

    const handler = (deleteTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes"> }) => Promise<void>;
    })._handler;

    await handler(createCtx(db, "clerk_owner"), {
      themeId: "theme_1" as Id<"themes">,
    });

    expect(db.themes).toHaveLength(0);
  });

  it("deleteTheme allows deletion when only locked snapshot-backed goals still reference it", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc());
    db.themes.push(themeDoc());
    db.weeklyGoals.push(weeklyGoalDoc({ status: "locked" }));
    db.weeklyGoalThemeSnapshots.push(snapshotDoc());

    const handler = (deleteTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes"> }) => Promise<void>;
    })._handler;

    await handler(createCtx(db, "clerk_owner"), {
      themeId: "theme_1" as Id<"themes">,
    });

    expect(db.themes).toHaveLength(0);
  });

  it("deleteTheme deletes live TTS files once the theme row is gone", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc());
    db.themes.push(
      themeDoc({
        words: [
          themeWord({
            word: "cat",
            answer: "kocka",
            wrongAnswers: ["strom", "auto", "more", "decoy1", "decoy2", "decoy3"],
            ttsStorageId: "storage_live" as Id<"_storage">,
          }),
        ],
      })
    );

    const storage = new InMemoryStorage();
    const handler = (deleteTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes"> }) => Promise<void>;
    })._handler;

    await handler(createCtx(db, "clerk_owner", storage), {
      themeId: "theme_1" as Id<"themes">,
    });

    expect(db.themes).toHaveLength(0);
    expect(storage.deleteCalls).toContain("storage_live" as Id<"_storage">);
  });

  it("deleteTheme keeps live TTS files when snapshots still reference them", async () => {
    const db = new InMemoryDb();
    db.users.push(userDoc());
    db.themes.push(
      themeDoc({
        words: [
          themeWord({
            word: "cat",
            answer: "kocka",
            wrongAnswers: ["strom", "auto", "more", "decoy1", "decoy2", "decoy3"],
            ttsStorageId: "storage_1" as Id<"_storage">,
          }),
        ],
      })
    );
    db.weeklyGoalThemeSnapshots.push(snapshotDoc());

    const storage = new InMemoryStorage();
    const handler = (deleteTheme as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes"> }) => Promise<void>;
    })._handler;

    await handler(createCtx(db, "clerk_owner", storage), {
      themeId: "theme_1" as Id<"themes">,
    });

    expect(storage.deleteCalls).toEqual([]);
  });

  it("applyGeneratedThemeTts applies matching items and rejects stale ones", async () => {
    const db = new InMemoryDb();
    db.themes.push(
      themeDoc({
        words: [
          themeWord({
            word: "cat",
            answer: "kocka",
            wrongAnswers: ["strom", "auto", "more", "decoy1", "decoy2", "decoy3"],
          }),
          themeWord({
            word: "dog",
            answer: "pes",
            wrongAnswers: ["mesto", "kniha", "pole", "decoy1", "decoy2", "decoy3"],
          }),
        ],
      })
    );

    const handler = (applyGeneratedThemeTts as unknown as {
      _handler: (
        ctx: unknown,
        args: {
          themeId: Id<"themes">; language?: "es";
          generated: Array<{
            index: number;
            sourceSignature: string;
            storageId: Id<"_storage">;
          }>;
        }
      ) => Promise<{ applied: number; skipped: number; rejectedStorageIds: Id<"_storage">[] }>;
    })._handler;

    const result = await handler({ db }, {
      themeId: "theme_1" as Id<"themes">, language: "es",
      generated: [
        {
          index: 0,
          sourceSignature: JSON.stringify(["cat", "kocka"]),
          storageId: "storage_ok" as Id<"_storage">,
        },
        {
          // Signature captured before "dog" was renamed → stale, must be rejected.
          index: 1,
          sourceSignature: JSON.stringify(["DOG_CHANGED", "pes"]),
          storageId: "storage_stale" as Id<"_storage">,
        },
      ],
    });

    expect(result.applied).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.rejectedStorageIds).toEqual(["storage_stale"]);
    expect(db.themes[0]?.words[0]?.versions.es?.ttsStorageId).toBe("storage_ok");
  });

  it("applyGeneratedThemeTts rejects a second generated file when the word already has TTS", async () => {
    const db = new InMemoryDb();
    db.themes.push(
      themeDoc({
        words: [
          themeWord({
            word: "cat",
            answer: "kocka",
            wrongAnswers: ["strom", "auto", "more", "decoy1", "decoy2", "decoy3"],
            ttsStorageId: "storage_first" as Id<"_storage">,
          }),
        ],
      })
    );

    const handler = (applyGeneratedThemeTts as unknown as {
      _handler: (
        ctx: unknown,
        args: {
          themeId: Id<"themes">; language?: "es";
          generated: Array<{
            index: number;
            sourceSignature: string;
            storageId: Id<"_storage">;
          }>;
        }
      ) => Promise<{ applied: number; skipped: number; rejectedStorageIds: Id<"_storage">[] }>;
    })._handler;

    const result = await handler({ db }, {
      themeId: "theme_1" as Id<"themes">, language: "es",
      generated: [
        {
          index: 0,
          sourceSignature: JSON.stringify(["cat", "kocka"]),
          storageId: "storage_second" as Id<"_storage">,
        },
      ],
    });

    expect(result).toEqual({
      applied: 0,
      skipped: 1,
      rejectedStorageIds: ["storage_second"],
    });
    expect(db.themes[0]?.words[0]?.versions.es?.ttsStorageId).toBe("storage_first");
  });

  it("applyGeneratedThemeTts routes sentence themes and applies matching rounds", async () => {
    const db = new InMemoryDb();
    // Sentence themes aren't part of the word-typed ThemeDoc fixture, so build the
    // doc inline and cast on push/read — the handler only reads contentType +
    // sentenceRounds and patches generically.
    const sentenceTheme = {
      _id: "theme_1" as Id<"themes">,
      _creationTime: Date.now(),
      name: "TRAVEL",
      description: "Travel",
      contentType: "sentence" as const,
      sentenceRounds: [
        themeSentence({
          englishPrompt: "The cat sleeps",
          targetSentence: "El gato duerme",
          distractors: ["come", "corre", "salta"],
        }),
        themeSentence({
          englishPrompt: "The dog runs",
          targetSentence: "El perro corre",
          distractors: ["lee", "vuela", "nada"],
        }),
      ],
      createdAt: Date.now(),
      ownerId: "user_1" as Id<"users">,
      visibility: "private" as const,
      friendsCanEdit: false,
    };
    db.themes.push(sentenceTheme as unknown as ThemeDoc);

    const handler = (applyGeneratedThemeTts as unknown as {
      _handler: (
        ctx: unknown,
        args: {
          themeId: Id<"themes">; language?: "es";
          generated: Array<{
            index: number;
            sourceSignature: string;
            storageId: Id<"_storage">;
          }>;
        }
      ) => Promise<{ applied: number; skipped: number; rejectedStorageIds: Id<"_storage">[] }>;
    })._handler;

    const result = await handler({ db }, {
      themeId: "theme_1" as Id<"themes">, language: "es",
      generated: [
        {
          index: 0,
          sourceSignature: JSON.stringify(["The cat sleeps", "El gato duerme"]),
          storageId: "storage_ok" as Id<"_storage">,
        },
        {
          // English prompt was edited mid-generation → stale, must be rejected.
          index: 1,
          sourceSignature: JSON.stringify(["The dog SPRINTS", "El perro corre"]),
          storageId: "storage_stale" as Id<"_storage">,
        },
      ],
    });

    expect(result.applied).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.rejectedStorageIds).toEqual(["storage_stale"]);
    const rounds = (db.themes[0] as unknown as {
      sentenceRounds: ThemeSentenceRound[];
    }).sentenceRounds;
    expect(rounds[0]?.versions.es?.ttsStorageId).toBe("storage_ok");
    expect(rounds[1]?.versions.es?.ttsStorageId).toBeUndefined();
  });

  it("toggleThemeArchive toggles archived state", async () => {
    const db = new InMemoryDb();
    db.users.push(
      userDoc({
        _id: "user_1" as Id<"users">,
        clerkId: "clerk_owner",
        archivedThemeIds: [],
      })
    );

    const handler = (toggleThemeArchive as unknown as {
      _handler: (ctx: unknown, args: { themeId: Id<"themes"> }) => Promise<boolean>;
    })._handler;

    const archived = await handler(createCtx(db, "clerk_owner"), {
      themeId: "theme_1" as Id<"themes">,
    });
    expect(archived).toBe(true);
    expect(db.users[0]?.archivedThemeIds).toEqual(["theme_1"]);

    const unarchived = await handler(createCtx(db, "clerk_owner"), {
      themeId: "theme_1" as Id<"themes">,
    });
    expect(unarchived).toBe(false);
    expect(db.users[0]?.archivedThemeIds).toEqual([]);
  });
});
