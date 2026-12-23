import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import { getInviteLanguageOptions } from "@/convex/challenges";
import { updateLearningLanguage } from "@/convex/userPreferences";
import { DuelTable } from "./testUtils/duelTable";
import {
  MULTILINGUAL_SENTENCES,
  MULTILINGUAL_WORDS,
  withoutLanguage,
} from "@/tests/testUtils/multilingualThemes";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T08:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

const notReady = (theme: string, language: string) => ({
  data: {
    code: "LANGUAGE_NOT_READY",
    message: expect.stringContaining(`"${theme}" is not in ${language} yet`),
  },
});

function inviteOptions(table: DuelTable, userId: Id<"users">, challengeId: Id<"challenges">) {
  return table.backend.run(getInviteLanguageOptions, userId, { challengeId });
}

describe("the languages of an invite", () => {
  it("are kept when the invited player accepts as is", async () => {
    const table = new DuelTable();
    const languages = { challenger: "es", opponent: "fr" } as const;
    const game = await table.start([table.addWordTheme()], languages, "pvp");
    expect(game.stored.languages).toEqual(languages);
  });

  it("can be switched by the invited player, for their own side only", async () => {
    const table = new DuelTable();
    const challengeId = await table.invite(
      [table.addWordTheme()],
      { challenger: "es", opponent: "fr" },
      "pvp"
    );
    const game = await table.accept(challengeId, "de");
    expect(game.stored.languages).toEqual({ challenger: "es", opponent: "de" });
    expect(Object.keys(game.stored.decks).sort()).toEqual(["de", "es"]);
    expect(table.backend.get(challengeId).languages.opponent).toBe("de");
  });

  it("stay fixed in the duel when a player changes their profile later", async () => {
    const table = new DuelTable();
    const game = await table.start([table.addWordTheme()], { challenger: "es", opponent: "fr" }, "pvp");
    await table.backend.run(updateLearningLanguage, table.bob, { learningLanguage: "de" });

    expect(table.backend.get(table.bob).learningLanguage).toBe("de");
    expect(game.stored.languages.opponent).toBe("fr");
    await game.answerCorrectly("opponent");
    expect((await game.view("opponent")).viewerLanguage).toBe("fr");
  });

  it("are carried by the notification the invited player answers from", async () => {
    const table = new DuelTable();
    const languages = { challenger: "de", opponent: "fr" } as const;
    await table.invite([table.addWordTheme()], languages, "relay");
    const [notification] = table.backend.all("notifications");
    expect(notification.payload).toMatchObject({ languages });
  });

  it("offer the invited player only languages every theme is complete in", async () => {
    const table = new DuelTable();
    const themeIds = [
      table.addWordTheme(),
      table.addSentenceTheme(withoutLanguage(MULTILINGUAL_SENTENCES, "de")),
    ];
    const challengeId = await table.invite(themeIds, { challenger: "es", opponent: "es" }, "pvp");

    expect(await inviteOptions(table, table.bob, challengeId)).toMatchObject({
      inviteeLanguages: ["es", "fr"],
    });
    expect(await inviteOptions(table, table.alice, challengeId)).toBeNull();
    await expect(table.accept(challengeId, "de")).rejects.toMatchObject(notReady("MORNING", "German"));
    expect(table.backend.get(challengeId).status).toBe("pending");
    expect(table.backend.all("duels")).toEqual([]);
  });
});

describe("a theme that misses a language", () => {
  const partialWords = withoutLanguage(MULTILINGUAL_WORDS, "fr", 2);

  it("cannot be sent when either player needs that language", async () => {
    const table = new DuelTable();
    const themeId = table.addWordTheme(partialWords);
    for (const languages of [
      { challenger: "fr", opponent: "es" },
      { challenger: "es", opponent: "fr" },
    ] as const) {
      await expect(table.invite([themeId], languages, "pvp")).rejects.toMatchObject(notReady("TOWN", "French"));
    }
    expect(table.backend.all("challenges")).toEqual([]);
    expect(table.backend.all("notifications")).toEqual([]);
  });

  it("still plays in the languages it is complete in", async () => {
    const table = new DuelTable();
    const game = await table.start(
      [table.addWordTheme(partialWords)],
      { challenger: "es", opponent: "de" },
      "pvp"
    );
    expect(game.stored.itemOrder).toHaveLength(MULTILINGUAL_WORDS.length);
  });

  it("cannot start a self-duel in it", async () => {
    const table = new DuelTable();
    await expect(table.startSelfDuel([table.addWordTheme(partialWords)], "fr")).rejects.toMatchObject(notReady("TOWN", "French"));
  });

  it("blocks accepting when it lost a language after the invite was sent", async () => {
    const table = new DuelTable();
    const themeId = table.addWordTheme();
    const challengeId = await table.invite([themeId], { challenger: "es", opponent: "fr" }, "pvp");
    table.backend.patch(themeId, { words: partialWords });
    await expect(table.accept(challengeId)).rejects.toMatchObject(notReady("TOWN", "French"));
  });

  it("leaves the invited player the languages that still work", async () => {
    const table = new DuelTable();
    const themeId = table.addWordTheme();
    const challengeId = await table.invite([themeId], { challenger: "es", opponent: "fr" }, "pvp");
    table.backend.patch(themeId, { words: partialWords });
    expect(await inviteOptions(table, table.bob, challengeId)).toMatchObject({
      isChallengerLanguageReady: true,
      inviteeLanguages: ["es", "de"],
    });
    expect((await table.accept(challengeId, "de")).stored.languages).toEqual({ challenger: "es", opponent: "de" });
  });

  it("offers no language when it is the challenger's that went missing, since none would work", async () => {
    const table = new DuelTable();
    const themeId = table.addWordTheme();
    const challengeId = await table.invite([themeId], { challenger: "fr", opponent: "es" }, "pvp");
    table.backend.patch(themeId, { words: partialWords });
    expect(await inviteOptions(table, table.bob, challengeId)).toMatchObject({
      isChallengerLanguageReady: false,
      inviteeLanguages: [],
    });
    for (const language of ["es", "fr", "de"] as const) {
      await expect(table.accept(challengeId, language)).rejects.toMatchObject(notReady("TOWN", "French"));
    }
  });
});
