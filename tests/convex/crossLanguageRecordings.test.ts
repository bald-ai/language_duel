import { beforeEach, describe, expect, it, vi } from "vitest";
import { getFunctionName } from "convex/server";
import type { ActionCtx } from "@/convex/_generated/server";
import type { Id } from "@/convex/_generated/dataModel";
import * as credits from "@/convex/credits";
import * as themes from "@/convex/themes";
import { generateThemeTtsForCurrentUser } from "@/convex/themes/generateThemeTtsAction";
import * as ttsGenerationLocks from "@/convex/ttsGenerationLocks";
import * as users from "@/convex/users";
import type { LearningLanguage } from "@/lib/languages";
import type { ThemeSentenceRound, ThemeWord } from "@/lib/themes/languageVersions";
import { generateTtsAudioWithFallback } from "@/lib/tts/providerAdapters";
import { MULTILINGUAL_SENTENCES, withoutLanguage } from "@/tests/testUtils/multilingualThemes";
import { DuelTable, ROLES } from "./testUtils/duelTable";

vi.mock("@/lib/tts/providerAdapters", () => ({ generateTtsAudioWithFallback: vi.fn() }));

type FunctionReference = Parameters<typeof getFunctionName>[0];
const MODULES: Record<string, Record<string, unknown>> = { credits, themes, ttsGenerationLocks, users };

/** "la radio" is spelled the same in Spanish and French, so its text cannot tell them apart. */
const SAME_SPELLING_WORDS: ThemeWord[] = [
  {
    word: "radio",
    versions: {
      es: { answer: "la radio", wrongAnswers: ["la tele", "el disco", "la red", "el cable", "la voz", "el cine"] },
      fr: { answer: "la radio", wrongAnswers: ["la télé", "le disque", "le fil", "la voix", "le film", "le son"] },
      de: { answer: "das Radio", wrongAnswers: ["der Film", "das Kino", "das Kabel", "der Ton", "die Platte", "das Netz"] },
    },
  },
  {
    word: "water",
    versions: {
      es: { answer: "el agua", wrongAnswers: ["el vino", "la leche", "el zumo", "el té", "la sopa", "el hielo"] },
      fr: { answer: "l'eau (f)", wrongAnswers: ["le vin", "le lait", "le jus", "le thé", "la soupe", "la glace"] },
      // German is not written yet, so its rows do not line up with the other languages.
    },
  },
];

/** Two sentences without recordings; the first is not written in French yet. */
const UNRECORDED_SENTENCES: ThemeSentenceRound[] = withoutLanguage(MULTILINGUAL_SENTENCES, "fr").map(
  (round) => ({
    ...round,
    versions: Object.fromEntries(
      Object.entries(round.versions).map(([language, version]) => [
        language,
        { ...version, ttsStorageId: undefined },
      ])
    ),
  })
);

class RecordingStudio {
  readonly table = new DuelTable();
  readonly themeId = this.table.addWordTheme(SAME_SPELLING_WORDS);
  readonly sentenceThemeId = this.table.addSentenceTheme(UNRECORDED_SENTENCES);
  private recordingCount = 0;

  /** Voice what a theme is missing in one language, through the real action. */
  record(language: LearningLanguage, themeId = this.themeId) {
    const { backend, alice } = this.table;
    const run = (reference: FunctionReference, args: object) => {
      const [moduleName, functionName] = getFunctionName(reference).split(":");
      return backend.run(MODULES[moduleName][functionName], alice, args);
    };
    const storage = {
      store: async () => `_storage_${language}_${++this.recordingCount}`,
      delete: async () => {},
    };
    const ctx = { runQuery: run, runMutation: run, storage };
    return generateThemeTtsForCurrentUser(ctx as unknown as ActionCtx, themeId, language);
  }

  get words(): ThemeWord[] {
    const theme = this.table.backend.get(this.themeId);
    if (theme.contentType !== "word") throw new Error("The studio records a word theme");
    return theme.words;
  }

  get sentenceRounds(): ThemeSentenceRound[] {
    const theme = this.table.backend.get(this.sentenceThemeId);
    if (theme.contentType !== "sentence") throw new Error("The studio records a sentence theme");
    return theme.sentenceRounds;
  }

  recordingOf(word: string, language: LearningLanguage): Id<"_storage"> | undefined {
    return this.words.find((item) => item.word === word)?.versions[language]?.ttsStorageId;
  }
}

function voicedTexts(): string[] {
  return vi.mocked(generateTtsAudioWithFallback).mock.calls.map(([{ text }]) => text);
}

describe("recordings of a theme in several languages", () => {
  beforeEach(() => {
    vi.mocked(generateTtsAudioWithFallback).mockReset().mockResolvedValue({
      audioBuffer: new ArrayBuffer(1),
      contentType: "audio/wav",
      provider: "resemble",
    });
  });

  it("are made separately for each language, even when the text is the same", async () => {
    const studio = new RecordingStudio();
    for (const language of ["de", "fr", "es"] as const) {
      expect(await studio.record(language)).toMatchObject({ failed: 0, skippedStale: 0 });
    }

    expect(voicedTexts()).toEqual(["das Radio", "la radio", "l'eau", "la radio", "el agua"]);
    for (const { word, versions } of studio.words) {
      for (const language of Object.keys(versions) as LearningLanguage[]) {
        expect(studio.recordingOf(word, language)).toMatch(new RegExp(`^_storage_${language}_`));
      }
    }
  });

  it("are made for sentences in the language that was asked for", async () => {
    const studio = new RecordingStudio();
    for (const [language, sentenceCount] of [["fr", 1], ["de", 2], ["es", 2]] as const) {
      vi.mocked(generateTtsAudioWithFallback).mockClear();
      expect(await studio.record(language, studio.sentenceThemeId)).toMatchObject({
        applied: sentenceCount,
        skippedStale: 0,
      });
      expect(voicedTexts()).toEqual(
        studio.sentenceRounds.flatMap(({ versions }) => versions[language]?.targetSentence ?? [])
      );
    }

    for (const [index, { versions }] of studio.sentenceRounds.entries()) {
      for (const [language, version] of Object.entries(versions)) {
        expect(version.ttsStorageId).toMatch(new RegExp(`^_storage_${language}_`));
        const { ttsStorageId: _recording, ...content } = version;
        expect(content).toEqual({
          ...UNRECORDED_SENTENCES[index].versions[language as LearningLanguage],
          ttsStorageId: undefined,
        });
      }
    }
  });

  it("are only dropped in the language whose answer changed", async () => {
    const studio = new RecordingStudio();
    await studio.record("es");
    await studio.record("fr");
    const spanishRecording = studio.recordingOf("radio", "es");
    const frenchWater = studio.recordingOf("water", "fr");

    await studio.table.backend.run(themes.updateTheme, studio.table.alice, {
      themeId: studio.themeId,
      language: "fr",
      words: studio.words.map(({ word, versions }) => ({
        word,
        sourcePrompt: word,
        ...versions.fr!,
        ...(word === "radio" ? { answer: "le poste" } : {}),
      })),
    });

    expect(studio.recordingOf("radio", "fr")).toBeUndefined();
    expect(studio.recordingOf("radio", "es")).toBe(spanishRecording);
    expect(studio.recordingOf("water", "fr")).toBe(frenchWater);
  });

  it("reach each player of a mixed duel in their own language", async () => {
    const studio = new RecordingStudio();
    await studio.record("es");
    await studio.record("fr");
    const languages = { challenger: "es", opponent: "fr" } as const;
    const duel = await studio.table.start([studio.themeId], languages, "pve");

    while (duel.stored.status === "active") {
      for (const role of ROLES) await duel.answerCorrectly(role);
    }

    for (const role of ROLES) {
      const { sessionItems } = await duel.view(role);
      expect(sessionItems).toHaveLength(SAME_SPELLING_WORDS.length);
      for (const { ttsStorageId } of sessionItems) {
        expect(ttsStorageId).toMatch(new RegExp(`^_storage_${languages[role]}_`));
      }
    }
  });
});
