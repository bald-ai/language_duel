/**
 * Duel decks. Each language in play has its own deck: the session items and the
 * question snapshots built from them. Decks are parallel, so position N is the
 * same English item in every deck, and two players learning the same language
 * share one.
 *
 * An own-words duel has one deck per player instead (`playerDecks`), because each
 * player brought their own themes. See lib/duel/ownWords.ts.
 *
 * Structural types on purpose: this file has no Convex imports.
 */

import { LEARNING_LANGUAGES, type LearningLanguage } from "../languages";

type PlayerRole = "challenger" | "opponent";

export type PlayerLanguages = Record<PlayerRole, LearningLanguage>;

/** Per-language data keyed by learning language. */
export type PerLanguage<TValue> = Partial<Record<LearningLanguage, TValue>>;

type DuelWithDecks<TDeck> = {
  languages: PlayerLanguages;
  decks: PerLanguage<TDeck>;
  playerDecks?: Record<PlayerRole, TDeck>;
};

/** The languages in play, without repeats and in a stable order. */
export function getLanguagesInPlay(languages: PlayerLanguages): LearningLanguage[] {
  return LEARNING_LANGUAGES.filter(
    (language) => language === languages.challenger || language === languages.opponent
  );
}

export function isMixedLanguageDuel(duel: { languages: PlayerLanguages }): boolean {
  return duel.languages.challenger !== duel.languages.opponent;
}

/** Whether each player brought their own themes, so they answer different items. */
export function isOwnWordsDuel(duel: { playerDecks?: unknown }): boolean {
  return duel.playerDecks !== undefined;
}

/** Build one value per language in play. */
export function buildPerLanguage<TValue>(
  languages: PlayerLanguages,
  build: (language: LearningLanguage) => TValue
): PerLanguage<TValue> {
  return Object.fromEntries(
    getLanguagesInPlay(languages).map((language) => [language, build(language)])
  ) as PerLanguage<TValue>;
}

export function getDeck<TDeck>(duel: DuelWithDecks<TDeck>, language: LearningLanguage): TDeck {
  const deck = duel.decks[language];
  if (!deck) throw new Error(`Duel has no ${language} deck`);
  return deck;
}

/** The deck a player answers from. */
export function getPlayerDeck<TDeck>(duel: DuelWithDecks<TDeck>, role: PlayerRole): TDeck {
  return duel.playerDecks?.[role] ?? getDeck(duel, duel.languages[role]);
}
