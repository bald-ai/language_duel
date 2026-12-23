/**
 * Fixtures for data that is stored per learning language. Tests that do not
 * care about languages build everything in Spanish through these helpers.
 */

import type { ThemeLanguageBarProps } from "@/app/themes/components/ThemeLanguageBar";
import type { Doc } from "@/convex/_generated/dataModel";
import type { ViewerSafeDuel } from "@/convex/helpers/viewerSafeDuel";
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

/**
 * A duel as a player's client receives it. Defaults to both players learning
 * Spanish; component tests fill in the round they need.
 */
export function viewerSafeDuel(fields: Partial<ViewerSafeDuel>): ViewerSafeDuel {
  const defaults: Partial<ViewerSafeDuel> = {
    viewerLanguage: "es",
    partnerLanguage: "es",
    partnerAnswers: null,
    partnerLastAnswerCorrect: null,
    hintRequesterQuestion: null,
    sentenceProgress: [],
    relayServedLanguage: null,
    relayServedQuestion: null,
    relayServedTtsStorageId: null,
    relayRemainingPositions: [],
    tbtPartnerBoard: null,
  };
  return { ...defaults, ...fields } as ViewerSafeDuel;
}

/** The language bar of an unsaved Spanish draft. */
export function draftLanguageBar(itemLabel: ThemeLanguageBarProps["itemLabel"]): ThemeLanguageBarProps {
  return {
    language: "es",
    progress: null,
    hasUnsavedChanges: false,
    canEdit: true,
    itemLabel,
    onSelectLanguage: () => {},
    missingCount: 0,
    isAddingLanguage: false,
    addLanguageError: null,
    creditsPerBatch: 1,
    onAddNextBatch: () => {},
  };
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
