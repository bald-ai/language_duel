/**
 * Builds the duel two players start when each brings their own themes. The rules
 * for pairing rounds are described in lib/duel/ownWords.ts.
 */

import { ConvexError } from "convex/values";
import type { Id } from "../_generated/dataModel";
import {
  buildDuelDeck,
  buildFirstRoundState,
  type DuelDeck,
  type DuelSessionFields,
} from "./sessionCreation";
import { requireThemesReadyForLanguage } from "./languageReadiness";
import { shuffleArray } from "./shuffle";
import type { DuelDifficultyPreset } from "../../lib/difficultyUtils";
import type { PlayerLanguages } from "../../lib/duel/decks";
import {
  countThemeRounds,
  formatRoundCounts,
  getSharedRounds,
  getTotalRounds,
  type RoundCounts,
} from "../../lib/duel/ownWords";
import type { LearningLanguage } from "../../lib/languages";
import {
  buildSessionItems,
  getSessionItemPrompt,
  getUniqueThemeIds,
  type SessionItem,
  type SessionThemeInput,
} from "../../lib/sessionItems";
import { normalizeEnglishPrompt } from "../../lib/stringUtils";
import { getThemeItemCount } from "../../lib/themes/themeContent";

const OWN_WORDS_DUEL_MODE = "pvp";

type ItemPair = { challenger: SessionItem; opponent: SessionItem };

const getPromptKey = (item: SessionItem) => normalizeEnglishPrompt(getSessionItemPrompt(item));

const isSharedPrompt = ({ challenger, opponent }: ItemPair) =>
  getPromptKey(challenger) === getPromptKey(opponent);

/**
 * Pair up one kind of item. Items both players brought are paired with each
 * other: in the same language, seeing the partner's answer first would otherwise
 * give away a word that is still to come.
 */
function pairItems(challengerItems: SessionItem[], opponentItems: SessionItem[]): ItemPair[] {
  const pairs: ItemPair[] = [];
  const challengerOnly: SessionItem[] = [];
  const opponentOnly = shuffleArray(opponentItems);
  for (const item of shuffleArray(challengerItems)) {
    const prompt = getPromptKey(item);
    const match = opponentOnly.findIndex((other) => getPromptKey(other) === prompt);
    if (match === -1) challengerOnly.push(item);
    else pairs.push({ challenger: item, opponent: opponentOnly.splice(match, 1)[0] });
  }
  const remaining = Math.min(challengerOnly.length, opponentOnly.length);
  for (let index = 0; index < remaining; index++) {
    pairs.push({ challenger: challengerOnly[index], opponent: opponentOnly[index] });
  }
  return pairs;
}

/**
 * A player whose themes overlap can have a second copy of a prompt both brought.
 * Move the round both answer ahead of it, so the copy gives nothing away.
 */
function playSharedPromptsFirst(rounds: ItemPair[]): ItemPair[] {
  const ordered = [...rounds];
  for (let index = 0; index < ordered.length; index++) {
    if (isSharedPrompt(ordered[index])) continue;
    const prompts = [ordered[index].challenger, ordered[index].opponent].map(getPromptKey);
    const shared = ordered.findIndex(
      (round, later) =>
        later > index && isSharedPrompt(round) && prompts.includes(getPromptKey(round.challenger))
    );
    if (shared !== -1) [ordered[index], ordered[shared]] = [ordered[shared], ordered[index]];
  }
  return ordered;
}

function buildRounds(challengerItems: SessionItem[], opponentItems: SessionItem[]): ItemPair[] {
  const rounds = shuffleArray(
    (["word", "sentence"] as const).flatMap((kind) =>
      pairItems(
        challengerItems.filter((item) => item.kind === kind),
        opponentItems.filter((item) => item.kind === kind)
      )
    )
  );
  return playSharedPromptsFirst(rounds);
}

/** How many words and sentences these themes bring to an own-words duel. */
export function countOwnWordsRounds(themes: readonly SessionThemeInput[]): RoundCounts {
  return countThemeRounds(
    themes.map((theme) => ({ contentType: theme.contentType, itemCount: getThemeItemCount(theme) }))
  );
}

function requireSharedRounds(
  challengerThemes: SessionThemeInput[],
  opponentThemes: SessionThemeInput[]
) {
  const challengerRounds = countOwnWordsRounds(challengerThemes);
  const opponentRounds = countOwnWordsRounds(opponentThemes);
  if (getTotalRounds(getSharedRounds(challengerRounds, opponentRounds)) > 0) return;
  throw new ConvexError({
    code: "INVALID_INPUT",
    message: `Your friend brings ${formatRoundCounts(challengerRounds)}. Pick a theme of the same kind to play together.`,
  });
}

export function buildOwnWordsDuelSession(args: {
  challengeId: Id<"challenges">;
  challengerId: Id<"users">;
  opponentId: Id<"users">;
  challengerThemes: SessionThemeInput[];
  opponentThemes: SessionThemeInput[];
  languages: PlayerLanguages;
  duelDifficultyPreset: DuelDifficultyPreset;
  createdAt: number;
}): DuelSessionFields {
  const { challengerThemes, opponentThemes, languages } = args;
  // Each theme only has to be ready in the language of the player who brings it.
  requireThemesReadyForLanguage(challengerThemes, languages.challenger);
  requireThemesReadyForLanguage(opponentThemes, languages.opponent);
  requireSharedRounds(challengerThemes, opponentThemes);

  const rounds = buildRounds(
    buildSessionItems(challengerThemes, languages.challenger),
    buildSessionItems(opponentThemes, languages.opponent)
  );
  // The items are stored in the order they are played.
  const itemOrder = rounds.map((_, position) => position);
  const buildPlayerDeck = (sessionItems: SessionItem[], language: LearningLanguage): DuelDeck =>
    buildDuelDeck({
      duelMode: OWN_WORDS_DUEL_MODE,
      sessionItems,
      itemOrder,
      language,
      preset: args.duelDifficultyPreset,
    });

  return {
    ...buildFirstRoundState(args.createdAt),
    challengeId: args.challengeId,
    challengerId: args.challengerId,
    opponentId: args.opponentId,
    themeIds: getUniqueThemeIds(rounds.flatMap(({ challenger, opponent }) => [challenger, opponent])),
    languages,
    decks: {},
    playerDecks: {
      challenger: buildPlayerDeck(rounds.map((round) => round.challenger), languages.challenger),
      opponent: buildPlayerDeck(rounds.map((round) => round.opponent), languages.opponent),
    },
    sourceType: "normal",
    itemOrder,
    duelDifficultyPreset: args.duelDifficultyPreset,
    duelMode: OWN_WORDS_DUEL_MODE,
  };
}
