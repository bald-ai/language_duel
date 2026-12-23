import { describe, expect, it } from "vitest";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { getDuel } from "@/convex/duels";
import type { ViewerSafeDuel, ViewerSafeDuelQuestion } from "@/convex/helpers/viewerSafeDuel";
import { NONE_OF_ABOVE } from "@/lib/answerShuffle";
import { createIndexedQuery } from "./testUtils/inMemoryDb";
import { sameLanguageDuel, themeWord } from "@/tests/testUtils/languageFixtures";

type UserDoc = Pick<
  Doc<"users">,
  "_id" | "_creationTime" | "clerkId" | "email" | "name" | "nickname" | "discriminator" | "imageUrl"
>;
type WordThemeDoc = Extract<Doc<"themes">, { contentType: "word" }>;
type ThemeDoc = Pick<WordThemeDoc, "_id" | "_creationTime" | "name" | "words">;
type DuelDoc = Doc<"duels">;

class InMemoryDb {
  constructor(
    public users: UserDoc[],
    public themes: ThemeDoc[],
    public duels: DuelDoc[]
  ) {}

  query(_table: "users") {
    return createIndexedQuery(this.users);
  }

  async get(id: Id<"users"> | Id<"themes"> | Id<"duels">) {
    return (
      this.users.find((user) => user._id === id) ??
      this.themes.find((theme) => theme._id === id) ??
      this.duels.find((duel) => duel._id === id) ??
      null
    );
  }
}

function createCtx(db: InMemoryDb, subject: string | null = "clerk_challenger") {
  return {
    db,
    auth: {
      getUserIdentity: async () => subject === null ? null : ({ subject }),
    },
  };
}

function userDoc(overrides: Partial<UserDoc>): UserDoc {
  return {
    _id: "user_1" as Id<"users">,
    _creationTime: 1,
    clerkId: "clerk_challenger",
    email: "challenger@example.com",
    name: "Challenger",
    nickname: "Challenger",
    discriminator: 1234,
    imageUrl: undefined,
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
    ...sameLanguageDuel({ sessionItems: [
      {
        kind: "word" as const, word: "cat",
        answer: "gato",
        wrongAnswers: ["perro", "pez", "ave"],
        themeId: "theme_1" as Id<"themes">,
        themeName: "Animals",
      },
    ], duelQuestions: [
      {
        kind: "word" as const, options: ["gato", "perro", "pez", "ave"],
        correctOption: "gato",
        difficulty: "easy",
        points: 1,
      },
    ] }),
    sourceType: "normal",
    duelMode: "pvp",
    status: "active",
    createdAt: 1,
    currentItemIndex: 0,
    itemOrder: [0],
    challengerAnswered: false,
    opponentAnswered: false,
    challengerScore: 0,
    opponentScore: 0,
    duelDifficultyPreset: "easy",
    questionStartTime: 1,
    hintPoolUsed: [],
    sentenceHintPoolUsed: [],
    currentQuestionHintFired: false,
    seed: 1,
    ...overrides,
  } as DuelDoc;
}

function themeDoc(): ThemeDoc {
  return {
    _id: "theme_1" as Id<"themes">,
    _creationTime: 1,
    name: "Animals",
    words: [
      themeWord({
        word: "hidden source word",
        answer: "secret-answer-from-theme",
        wrongAnswers: ["wrong one", "wrong two", "wrong three"],
      }),
    ],
  };
}

const getDuelHandler = (getDuel as unknown as {
  _handler: (
    ctx: unknown,
    args: { duelId: Id<"duels"> }
  ) => Promise<{ duel: ViewerSafeDuel; themes: Array<{ _id: Id<"themes">; name: string }> } | null>;
})._handler;

describe("duels.getDuel viewer-safe DTO", () => {
  it.each(["signed out", "unknown user", "outsider", "missing duel"])("returns null for %s without disclosing session data", async state => {
    const users = [userDoc({}), userDoc({ nickname: "Learner", _id: "outsider" as Id<"users">, clerkId: "outsider" })];
    const db = new InMemoryDb(users, [themeDoc()], state === "missing duel" ? [] : [duelDoc()]);
    const subject = state === "signed out" ? null : state === "unknown user" ? "missing" : state === "outsider" ? "outsider" : "clerk_challenger";
    await expect(getDuelHandler(createCtx(db, subject), { duelId: "duel_1" as Id<"duels"> })).resolves.toBeNull();
  });

  it.each(["challenger", "opponent"] as const)("keeps the %s viewer's safe data when the other user was deleted", async role => {
    const viewer = role === "challenger" ? userDoc({}) : userDoc({ nickname: "Opponent", _id: "user_2" as Id<"users">, clerkId: "clerk_opponent", name: "Opponent" });
    const db = new InMemoryDb([viewer], [themeDoc()], [duelDoc()]);
    const result = await getDuelHandler(createCtx(db, viewer.clerkId), { duelId: "duel_1" as Id<"duels"> });
    expect(result).toMatchObject({ viewerRole: role, viewer: { _id: viewer._id }, [role]: { _id: viewer._id } });
    expect(result).toHaveProperty(role === "challenger" ? "opponent" : "challenger", null);
  });

  it.each(["active", "completed", "stopped"] as const)("reveals past/current/future answers according to %s status and the opponent's answer", async status => {
    const base = duelDoc();
    const duel = duelDoc({ status, currentItemIndex: 1, opponentAnswered: true, challengerAnswered: false,
      ...sameLanguageDuel({ sessionItems: Array.from({ length: 3 }, () => ({ ...base.decks.es!.sessionItems[0] })), duelQuestions: Array.from({ length: 3 }, () => ({ ...base.decks.es!.duelQuestions[0] })) }), itemOrder: [0, 1, 2],
    });
    const db = new InMemoryDb([userDoc({}), userDoc({ nickname: "Learner", _id: "user_2" as Id<"users">, clerkId: "clerk_opponent" })], [themeDoc()], [duel]);
    const result = await getDuelHandler(createCtx(db, "clerk_opponent"), { duelId: duel._id });
    expect(result?.duel.duelQuestions.map(q => q.answerRevealedToViewer)).toEqual(status === "active" ? [true, true, false] : [true, true, true]);
    expect(result?.duel.sessionItems.map(item => item.kind === "word" ? item.answer : item.targetSentence)).toEqual(status === "active" ? ["gato", "gato", ""] : ["gato", "gato", "gato"]);
  });

  it("hides answer keys before the viewer has answered", async () => {
    const db = new InMemoryDb(
      [
        userDoc({ nickname: "Learner", _id: "user_1" as Id<"users">, clerkId: "clerk_challenger" }),
        userDoc({ nickname: "Learner", _id: "user_2" as Id<"users">, clerkId: "clerk_opponent" }),
      ],
      [themeDoc()],
      [duelDoc()]
    );

    const result = await getDuelHandler(createCtx(db), { duelId: "duel_1" as Id<"duels"> });

    const firstItem = result?.duel.sessionItems[0];
    expect(firstItem && firstItem.kind === "word" ? firstItem.answer : undefined).toBe("");
    expect(result?.duel.duelQuestions?.[0]).not.toHaveProperty("correctOption");
    expect(result?.duel.duelQuestions[0].answerRevealedToViewer).toBe(false);
    expect(result).not.toHaveProperty("theme");
    expect(result?.themes).toEqual([{ _id: "theme_1", name: "Animals" }]);
    expect(JSON.stringify(result)).not.toContain("secret-answer-from-theme");
  });

  it("reveals answer keys after the viewer has answered", async () => {
    const db = new InMemoryDb(
      [
        userDoc({ nickname: "Learner", _id: "user_1" as Id<"users">, clerkId: "clerk_challenger" }),
        userDoc({ nickname: "Learner", _id: "user_2" as Id<"users">, clerkId: "clerk_opponent" }),
      ],
      [themeDoc()],
      [duelDoc({ challengerAnswered: true })]
    );

    const result = await getDuelHandler(createCtx(db), { duelId: "duel_1" as Id<"duels"> });

    const firstItemRevealed = result?.duel.sessionItems[0];
    expect(firstItemRevealed && firstItemRevealed.kind === "word" ? firstItemRevealed.answer : undefined).toBe("gato");
    const firstQuestion = result?.duel.duelQuestions?.[0];
    expect(firstQuestion && firstQuestion.kind === "word" ? firstQuestion.correctOption : undefined).toBe("gato");
    expect(firstQuestion?.answerRevealedToViewer).toBe(true);
  });
});

type RelaySafeResult = {
  duel: Record<string, unknown> & {
    sessionItems: Array<{
      kind: "word" | "sentence";
      answer?: string;
      targetSentence?: string;
      ttsStorageId?: unknown;
    }>;
    relayServedQuestion: (ViewerSafeDuelQuestion & { correctOption?: string }) | null;
    relayRemainingPositions: number[];
    duelQuestions: unknown[];
  };
};

function relayDuelDoc(overrides: Partial<DuelDoc> = {}): DuelDoc {
  return duelDoc({
    duelMode: "relay",
    ...sameLanguageDuel({ sessionItems: duelDoc().decks.es!.sessionItems, duelQuestions: [
      { kind: "word" as const, options: ["gato", "perro", "pez", "ave", "casa", "mesa"], correctOption: "gato", difficulty: "medium", points: 1 },
    ], relayHardQuestions: [
      { kind: "word" as const, options: ["gato", "perro", "pez", "ave", "casa", NONE_OF_ABOVE], correctOption: NONE_OF_ABOVE, difficulty: "hard", points: 1 },
    ] }),
    relayPicker: "challenger",
    relayPhase: "answer",
    relayAssignedIndex: 0,
    relayResolvedIndices: [],
    relayHardUpgradeIndices: [],
    relayHardBudget: { challenger: 1, opponent: 1 },
    relayAnswerStartedAt: 1000,
    ...overrides,
  });
}

function relaySentenceDuelDoc(overrides: Partial<DuelDoc> = {}): DuelDoc {
  return relayDuelDoc({
    ...sameLanguageDuel({ sessionItems: [
      {
        kind: "sentence",
        englishPrompt: "I want coffee",
        targetSentence: "secret-relay-sentence",
        wordMeanings: ["I", "want", "coffee"],
        freeWordPositions: [],
        distractors: ["leak1", "leak2", "leak3"],
        ttsStorageId: "relay_sentence_audio" as Id<"_storage">,
        themeId: "theme_1" as Id<"themes">,
        themeName: "Cafe",
      },
    ], duelQuestions: [
      {
        kind: "sentence",
        englishPrompt: "I want coffee",
        targetSentence: "secret-relay-sentence",
        tilePool: ["Quiero", "cafe", "leak1"],
        tileMeanings: [null, "coffee", null],
      },
    ], relayHardQuestions: [
      {
        kind: "sentence",
        englishPrompt: "I want coffee",
        targetSentence: "secret-relay-sentence",
        tilePool: ["Quiero", "cafe", "leak1"],
        tileMeanings: [null, "coffee", null],
      },
    ] }),
    itemOrder: [0],
    relayAssignedIndex: 0,
    ...overrides,
  } as Partial<DuelDoc>);
}

async function getRelayDuel(duel: DuelDoc): Promise<RelaySafeResult | null> {
  const db = new InMemoryDb(
    [
      userDoc({ nickname: "Learner", _id: "user_1" as Id<"users">, clerkId: "clerk_challenger" }),
      userDoc({ nickname: "Learner", _id: "user_2" as Id<"users">, clerkId: "clerk_opponent" }),
    ],
    [themeDoc()],
    [duel]
  );
  return (await getDuelHandler(createCtx(db), { duelId: "duel_1" as Id<"duels"> })) as RelaySafeResult | null;
}

describe("duels.getDuel relay viewer-safe DTO", () => {
  it("never ships the relay answer keys", async () => {
    const result = await getRelayDuel(relayDuelDoc());
    expect(result?.duel.duelQuestions).toEqual([]);
    expect(result?.duel).not.toHaveProperty("decks");
    expect(result?.duel).not.toHaveProperty("relayHardQuestions");
    expect(JSON.stringify(result)).not.toContain("secret-answer-from-theme");
  });

  it("masks the served question during the answer phase and blanks session answers", async () => {
    const result = await getRelayDuel(relayDuelDoc({ relayPhase: "answer" }));
    expect(result?.duel.relayServedQuestion).not.toBeNull();
    expect(result?.duel.relayServedQuestion).not.toHaveProperty("correctOption");
    expect(result?.duel.relayServedQuestion?.answerRevealedToViewer).toBe(false);
    expect(result?.duel.sessionItems[0].answer).toBe("");
    expect(result?.duel.sessionItems[0].ttsStorageId).toBeUndefined();
  });

  it("returns no served question during the pick phase, only the remaining pool", async () => {
    const result = await getRelayDuel(
      relayDuelDoc({ relayPhase: "pick", relayAssignedIndex: undefined })
    );
    expect(result?.duel.relayServedQuestion).toBeNull();
    expect(result?.duel.relayRemainingPositions).toEqual([0]);
  });

  it("reveals the served question during feedback", async () => {
    const result = await getRelayDuel(relayDuelDoc({ relayPhase: "feedback" }));
    expect(result?.duel.relayServedQuestion?.answerRevealedToViewer).toBe(true);
    expect(result?.duel.relayServedQuestion?.correctOption).toBe("gato");
  });

  it("serves the hard variant for an upgraded position", async () => {
    const result = await getRelayDuel(
      relayDuelDoc({ relayPhase: "feedback", relayHardUpgradeIndices: [0] })
    );
    expect(result?.duel.relayServedQuestion?.correctOption).toBe(NONE_OF_ABOVE);
  });

  it("restores real session answers once the duel is over", async () => {
    const result = await getRelayDuel(
      relayDuelDoc({ status: "completed", relayPhase: "pick", relayAssignedIndex: undefined })
    );
    expect(result?.duel.sessionItems[0].answer).toBe("gato");
  });

  it("masks sentence audio during relay answer phase", async () => {
    const result = await getRelayDuel(relaySentenceDuelDoc({ relayPhase: "answer" }));
    expect(result?.duel.relayServedQuestion).not.toHaveProperty("targetSentence");
    expect(result?.duel.sessionItems[0].kind).toBe("sentence");
    expect(result?.duel.sessionItems[0].targetSentence).toBe("");
    expect(result?.duel.sessionItems[0].ttsStorageId).toBeUndefined();
    expect(JSON.stringify(result)).not.toContain("secret-relay-sentence");
  });

  it("reveals served sentence audio during relay feedback", async () => {
    const result = await getRelayDuel(relaySentenceDuelDoc({ relayPhase: "feedback" }));
    expect(result?.duel.relayServedQuestion?.answerRevealedToViewer).toBe(true);
    expect(result?.duel.relayServedQuestion).toHaveProperty(
      "targetSentence",
      "secret-relay-sentence"
    );
    expect(result?.duel.sessionItems[0].ttsStorageId).toBe("relay_sentence_audio");
  });
});

describe("duels.getDuel sentence masking (Task 21)", () => {
  function sentenceDuelDoc(overrides: Partial<DuelDoc> = {}): DuelDoc {
    return duelDoc({
      ...sameLanguageDuel({ sessionItems: [
        {
          kind: "sentence",
          englishPrompt: "I want coffee",
          targetSentence: "secret-spanish-sentence",
          wordMeanings: ["secret", "target", "sentence"],
          freeWordPositions: [],
          distractors: ["leak1", "leak2", "leak3"],
          ttsStorageId: "secret_sentence_audio" as Id<"_storage">,
          themeId: "theme_1" as Id<"themes">,
          themeName: "Cafe",
        },
      ], duelQuestions: [
        {
          kind: "sentence",
          englishPrompt: "I want coffee",
          targetSentence: "secret-spanish-sentence",
          tilePool: ["Quiero", "cafe", "leak1", "leak2", "leak3"],
          tileMeanings: [null, "coffee", null, null, null],
        },
      ] }),
      itemOrder: [0],
      currentItemIndex: 0,
      ...overrides,
    });
  }

  it("strips targetSentence and distractors from session items during active play", async () => {
    const db = new InMemoryDb(
      [
        userDoc({ nickname: "Learner", _id: "user_1" as Id<"users">, clerkId: "clerk_challenger" }),
        userDoc({ nickname: "Learner", _id: "user_2" as Id<"users">, clerkId: "clerk_opponent" }),
      ],
      [themeDoc()],
      [sentenceDuelDoc()]
    );
    const result = await getDuelHandler(createCtx(db), { duelId: "duel_1" as Id<"duels"> });
    const item = result?.duel.sessionItems[0];
    expect(item?.kind).toBe("sentence");
    if (item?.kind === "sentence") {
      expect(item.targetSentence).toBe("");
      expect(item.wordMeanings).toEqual([]);
      expect(item.freeWordPositions).toEqual([]);
      expect(item.distractors).toEqual([]);
      expect(item.ttsStorageId).toBeUndefined();
    }
    // The tile pool still ships — players need it to render. The answer key
    // itself (the canonical sentence) must not appear anywhere in the payload
    // while the duel is active.
    expect(JSON.stringify(result)).not.toContain("secret-spanish-sentence");
  });

  it("strips targetSentence from the question snapshot until the round reveals", async () => {
    const db = new InMemoryDb(
      [
        userDoc({ nickname: "Learner", _id: "user_1" as Id<"users">, clerkId: "clerk_challenger" }),
        userDoc({ nickname: "Learner", _id: "user_2" as Id<"users">, clerkId: "clerk_opponent" }),
      ],
      [themeDoc()],
      [sentenceDuelDoc()]
    );
    const result = await getDuelHandler(createCtx(db), { duelId: "duel_1" as Id<"duels"> });
    const q = result?.duel.duelQuestions?.[0];
    expect(q?.kind).toBe("sentence");
    expect(q).not.toHaveProperty("targetSentence");
    expect(q?.kind === "sentence" ? q.tileMeanings : undefined).toEqual([
      null,
      "coffee",
      null,
      null,
      null,
    ]);
  });

  it("restores the spanish sentence once the viewer has answered", async () => {
    const db = new InMemoryDb(
      [
        userDoc({ nickname: "Learner", _id: "user_1" as Id<"users">, clerkId: "clerk_challenger" }),
        userDoc({ nickname: "Learner", _id: "user_2" as Id<"users">, clerkId: "clerk_opponent" }),
      ],
      [themeDoc()],
      [sentenceDuelDoc({ challengerAnswered: true })]
    );
    const result = await getDuelHandler(createCtx(db), { duelId: "duel_1" as Id<"duels"> });
    const q = result?.duel.duelQuestions?.[0];
    expect(q?.kind === "sentence" ? q.targetSentence : undefined).toBe(
      "secret-spanish-sentence"
    );
    const item = result?.duel.sessionItems[0];
    expect(item?.kind === "sentence" ? item.ttsStorageId : undefined).toBe(
      "secret_sentence_audio"
    );
  });
});
