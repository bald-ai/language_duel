/**
 * Fixtures for data that is stored per learning language. Tests that do not
 * care about languages build everything in Spanish through these helpers.
 */

import type { Doc } from "@/convex/_generated/dataModel";
import { buildViewerSafeDuel, type ViewerSafeDuel } from "@/convex/helpers/viewerSafeDuel";
import type { PlayerLanguages } from "@/lib/duel/decks";
import type { LearningLanguage } from "@/lib/languages";
import {
  isSessionSentenceItem,
  isSessionWordItem,
  type SessionItem,
  type SessionSentenceItem,
  type SessionThemeInput,
  type SessionWordItem,
} from "@/lib/sessionItems";
import type {
  SentenceRoundRow,
  ThemeSentenceRound,
  ThemeWord,
} from "@/lib/themes/languageVersions";
import type { WordEntry } from "@/lib/types";

type SentenceRow = Omit<SentenceRoundRow, "wordMeanings" | "freeWordPositions"> &
  Partial<SentenceRoundRow>;
type DuelDeck = NonNullable<Doc<"duels">["decks"]["es"]>;

/** A theme word that exists in one language. */
export function themeWord(
  { word, ...version }: WordEntry,
  language: LearningLanguage = "es"
): ThemeWord {
  return { word, versions: { [language]: version } };
}

/** A theme sentence that exists in one language. */
export function themeSentence(
  { englishPrompt, wordMeanings = [], freeWordPositions = [], ...version }: SentenceRow,
  language: LearningLanguage = "es"
): ThemeSentenceRound {
  return {
    englishPrompt,
    versions: { [language]: { ...version, wordMeanings, freeWordPositions } },
  };
}

/**
 * The language fields of a duel where both players learn the same language.
 * Rules that only read questions can leave the session items out.
 */
export function sameLanguageDuel(
  deck: Partial<DuelDeck>,
  language: LearningLanguage = "es"
): Pick<Doc<"duels">, "languages" | "decks"> {
  return {
    languages: { challenger: language, opponent: language },
    decks: { [language]: { sessionItems: [], duelQuestions: [], ...deck } },
  };
}

/** A stored duel as one player's client receives it. */
export function viewerSafeDuel(
  duel: Doc<"duels">,
  viewerRole: "challenger" | "opponent" = "challenger"
): ViewerSafeDuel {
  return buildViewerSafeDuel(duel, viewerRole);
}

export const SPANISH_PLAYERS: PlayerLanguages = { challenger: "es", opponent: "es" };

/** The one-language themes that a flat list of session items would come from. */
export function themesFromSessionItems(
  sessionItems: SessionItem[],
  language: LearningLanguage = "es"
): SessionThemeInput[] {
  return [...new Set(sessionItems.map((item) => item.themeId))].map((themeId) => {
    const items = sessionItems.filter((item) => item.themeId === themeId);
    const identity = { _id: themeId, name: items[0].themeName };
    return items[0].kind === "word"
      ? {
          ...identity,
          contentType: "word" as const,
          words: items.filter(isSessionWordItem).map((item) => themeWord(toWordEntry(item), language)),
        }
      : {
          ...identity,
          contentType: "sentence" as const,
          sentenceRounds: items
            .filter(isSessionSentenceItem)
            .map((item) => themeSentence(toSentenceRow(item), language)),
        };
  });
}

function toWordEntry({ word, answer, wrongAnswers, ttsStorageId }: SessionWordItem): WordEntry {
  return { word, answer, wrongAnswers, ...(ttsStorageId ? { ttsStorageId } : {}) };
}

function toSentenceRow(item: SessionSentenceItem): SentenceRoundRow {
  const { kind: _kind, themeId: _themeId, themeName: _themeName, ...row } = item;
  return row;
}
