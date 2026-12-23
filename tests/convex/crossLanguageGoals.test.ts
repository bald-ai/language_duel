import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  completeSpacedRepetitionDuelInternal,
  completeWeeklyGoalMilestoneDuelInternal,
} from "@/convex/gameplay";
import * as repetitions from "@/convex/weeklyGoalRepetitions";
import * as goals from "@/convex/weeklyGoals";
import { updateLearningLanguage } from "@/convex/userPreferences";
import {
  MULTILINGUAL_SENTENCES,
  MULTILINGUAL_WORDS,
  withoutLanguage,
} from "@/tests/testUtils/multilingualThemes";
import { DuelTable, ROLES, type DuelGame } from "./testUtils/duelTable";

const DAY_MS = 24 * 60 * 60 * 1000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T08:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

/** Alice learns Spanish, Bob French, and they share a goal with words and sentences. */
class SharedGoal {
  readonly table = new DuelTable();
  goalId!: Id<"weeklyGoals">;
  themeIds: Id<"themes">[] = [];

  static async create(): Promise<SharedGoal> {
    const shared = new SharedGoal();
    const { backend, alice, bob } = shared.table;
    await backend.run(updateLearningLanguage, alice, { learningLanguage: "es" });
    await backend.run(updateLearningLanguage, bob, { learningLanguage: "fr" });
    shared.goalId = await backend.run(goals.createSharedGoal, alice, { partnerId: bob });
    return shared;
  }

  get stored(): Doc<"weeklyGoals"> {
    return this.table.backend.get(this.goalId);
  }

  run<TResult = unknown>(user: "alice" | "bob", fn: unknown, args: object = {}): Promise<TResult> {
    return this.table.backend.run(fn, this.table[user], { goalId: this.goalId, ...args });
  }

  async addThemes(themeIds: Id<"themes">[]): Promise<void> {
    this.themeIds = themeIds;
    for (const themeId of themeIds) await this.run("alice", goals.addTheme, { themeId });
    await this.run("alice", goals.setGoalEndDate, { endDate: Date.now() + 7 * DAY_MS });
  }

  async lock(): Promise<void> {
    await this.run("alice", goals.lockGoal);
    await this.run("bob", goals.lockGoal);
  }

  /** Both participants tick these themes off. */
  async completeThemes(themeIds: Id<"themes">[]): Promise<void> {
    for (const themeId of themeIds) {
      await this.run("alice", goals.toggleCompletion, { themeId });
      await this.run("bob", goals.toggleCompletion, { themeId });
    }
  }

  async playBoss(challenger: "alice" | "bob", bossType: "mini" | "big"): Promise<DuelGame> {
    const challengeId = await this.run<Id<"challenges">>(challenger, goals.createBossChallenge, {
      bossType,
      duelMode: "pve",
    });
    return this.table.accept(challengeId);
  }
}

async function lockedGoal(): Promise<SharedGoal> {
  const goal = await SharedGoal.create();
  await goal.addThemes([goal.table.addWordTheme(), goal.table.addSentenceTheme()]);
  await goal.lock();
  return goal;
}

async function winEveryRound(game: DuelGame): Promise<void> {
  while (game.stored.status === "active") {
    for (const role of ROLES) await game.answerCorrectly(role);
  }
  expect(game.stored.status).toBe("completed");
  const { backend } = game.table;
  if (game.stored.sourceType === "boss") {
    await backend.runScheduled(
      "gameplay:completeWeeklyGoalMilestoneDuelInternal",
      completeWeeklyGoalMilestoneDuelInternal
    );
  } else {
    await backend.runScheduled(
      "gameplay:completeSpacedRepetitionDuelInternal",
      completeSpacedRepetitionDuelInternal
    );
  }
}

describe("the languages of a shared weekly goal", () => {
  it("start as what each participant is learning", async () => {
    const goal = await SharedGoal.create();
    expect(goal.stored).toMatchObject({ creatorLanguage: "es", partnerLanguage: "fr" });
  });

  it("are chosen by each participant for themselves", async () => {
    const goal = await SharedGoal.create();
    await goal.run("bob", goals.setGoalLanguage, { language: "de" });
    expect(goal.stored).toMatchObject({ creatorLanguage: "es", partnerLanguage: "de" });
  });

  it("freeze when their owner locks the goal", async () => {
    const goal = await SharedGoal.create();
    await goal.addThemes([goal.table.addWordTheme(), goal.table.addSentenceTheme()]);
    await goal.run("alice", goals.lockGoal);

    await expect(goal.run("alice", goals.setGoalLanguage, { language: "de" })).rejects.toThrow(
      "The language can only change before you lock the goal"
    );
    await goal.run("bob", goals.setGoalLanguage, { language: "de" });
    await goal.run("bob", goals.lockGoal);
    await expect(goal.run("bob", goals.setGoalLanguage, { language: "fr" })).rejects.toThrow(
      "The language can only change before you lock the goal"
    );
    expect(goal.stored).toMatchObject({
      status: "locked",
      creatorLanguage: "es",
      partnerLanguage: "de",
    });
  });

  it("must be complete in every theme before anyone can lock", async () => {
    const goal = await SharedGoal.create();
    const wordThemeId = goal.table.addWordTheme(withoutLanguage(MULTILINGUAL_WORDS, "fr"));
    const sentenceThemeId = goal.table.addSentenceTheme(
      withoutLanguage(MULTILINGUAL_SENTENCES, "de")
    );
    await goal.addThemes([wordThemeId, sentenceThemeId]);

    const gaps = [{ themeId: wordThemeId, missingLanguages: ["fr"] }];
    expect(await goal.run("alice", goals.getGoalLanguageGaps)).toEqual(gaps);
    expect(await goal.run("bob", goals.getGoalLanguageGaps)).toEqual(gaps);
    await expect(goal.run("alice", goals.lockGoal)).rejects.toMatchObject({
      data: { code: "LANGUAGE_NOT_READY" },
    });
    expect(goal.stored.creatorLocked).toBe(false);

    goal.table.backend.patch(wordThemeId, { words: MULTILINGUAL_WORDS });
    expect(await goal.run("alice", goals.getGoalLanguageGaps)).toEqual([]);
    await goal.lock();
    expect(goal.stored.status).toBe("locked");
  });
});

describe("a locked goal between two languages", () => {
  it("gives each participant practice in their own language", async () => {
    const goal = await lockedGoal();
    const { backend, alice, bob } = goal.table;
    const args = { weeklyGoalId: goal.goalId };
    expect(await backend.run(goals.getWeeklyGoalPracticeThemes, alice, args)).toMatchObject({
      ok: true,
      language: "es",
    });
    expect(await backend.run(goals.getWeeklyGoalPracticeThemes, bob, args)).toMatchObject({
      ok: true,
      language: "fr",
    });
  });

  it("plays the boss with each participant in their own language, whoever starts it", async () => {
    const goal = await lockedGoal();
    await goal.completeThemes(goal.themeIds.slice(0, 1));

    const miniBoss = await goal.playBoss("bob", "mini");
    expect(miniBoss.stored.languages).toEqual({ challenger: "fr", opponent: "es" });
    await winEveryRound(miniBoss);
    expect(goal.stored.miniBossStatus).toBe("defeated");

    await goal.completeThemes(goal.themeIds.slice(1));
    const bigBoss = await goal.playBoss("alice", "big");
    expect(bigBoss.stored.languages).toEqual({ challenger: "es", opponent: "fr" });
    await winEveryRound(bigBoss);
    expect(goal.stored).toMatchObject({ bigBossStatus: "defeated", status: "completed" });
  });

  it("refuses another language when a boss invite is accepted", async () => {
    const goal = await lockedGoal();
    await goal.completeThemes(goal.themeIds.slice(0, 1));
    const challengeId = await goal.run<Id<"challenges">>("alice", goals.createBossChallenge, {
      bossType: "mini",
      duelMode: "pve",
    });
    await expect(goal.table.accept(challengeId, "de")).rejects.toThrow(
      "Weekly goal duels keep the goal's languages"
    );
  });

  it("keeps the goal's languages when a profile changes later", async () => {
    const goal = await lockedGoal();
    await goal.table.backend.run(updateLearningLanguage, goal.table.bob, { learningLanguage: "de" });
    await goal.completeThemes(goal.themeIds.slice(0, 1));
    expect((await goal.playBoss("alice", "mini")).stored.languages.opponent).toBe("fr");
  });

  it("practices the boss alone in the participant's own language", async () => {
    const goal = await lockedGoal();
    await goal.completeThemes(goal.themeIds.slice(0, 1));
    for (const [user, language] of [["alice", "es"], ["bob", "fr"]] as const) {
      const soloPracticeSessionId = await goal.run(user, goals.startBossSoloPractice, {
        bossType: "mini",
      });
      const session = await goal.table.backend.run<object, { language: string; sessionItems: unknown }>(
        goals.getBossPracticeSession,
        goal.table[user],
        { soloPracticeSessionId } as object
      );
      expect(session.language).toBe(language);
      const answers = JSON.stringify(session.sessionItems);
      for (const { versions } of MULTILINGUAL_WORDS) {
        expect(answers).toContain(versions[language]!.answer);
        expect(answers).not.toContain(versions[language === "es" ? "fr" : "es"]!.answer);
      }
    }
  });

  it("repeats a completed goal in the same languages", async () => {
    const goal = await lockedGoal();
    await goal.completeThemes(goal.themeIds);
    await winEveryRound(await goal.playBoss("alice", "big"));
    vi.setSystemTime(Date.now() + 30 * DAY_MS);

    const { backend, alice, bob } = goal.table;
    const weeklyGoalId = goal.goalId;
    const soloSessionId = await backend.run<object, Id<"soloPracticeSessions">>(
      repetitions.startRepetitionSoloPractice,
      bob,
      { weeklyGoalId }
    );
    expect(backend.get(soloSessionId).language).toBe("fr");

    const challengeId = await backend.run<object, Id<"challenges">>(
      repetitions.createRepetitionChallenge,
      alice,
      { weeklyGoalId, duelMode: "pve" }
    );
    const duel = await goal.table.accept(challengeId);
    expect(duel.stored.languages).toEqual({ challenger: "es", opponent: "fr" });
    await winEveryRound(duel);
    const records = backend.all("weeklyGoalRepetitions");
    expect(records.map(({ completedSteps }) => completedSteps.length)).toEqual([1, 1]);
  });
});
