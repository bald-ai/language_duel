/**
 * Own-words duels: two players share one PvP duel, and each answers items from
 * their own themes in their own language.
 *
 * Both answer the same kind of round at the same time, because words and
 * sentences have different timers and points. The player with fewer words decides
 * how many word rounds there are, and the same goes for sentences. The player
 * with more gets a random selection, so nobody has to answer extra rounds.
 */

import type { ThemeContentType } from "../themes/sentenceTypes";

export const OWN_WORDS_DUEL_NAME = "Own Words Duel";

/** How many words and sentences a player brings, or how many rounds of each are played. */
export interface RoundCounts {
  words: number;
  sentences: number;
}

export function countThemeRounds(
  themes: ReadonlyArray<{ contentType: ThemeContentType; itemCount: number }>
): RoundCounts {
  const countItems = (contentType: ThemeContentType) =>
    themes
      .filter((theme) => theme.contentType === contentType)
      .reduce((total, theme) => total + theme.itemCount, 0);
  return { words: countItems("word"), sentences: countItems("sentence") };
}

export function getTotalRounds({ words, sentences }: RoundCounts): number {
  return words + sentences;
}

/** The rounds two players can play together. */
export function getSharedRounds(first: RoundCounts, second: RoundCounts): RoundCounts {
  return {
    words: Math.min(first.words, second.words),
    sentences: Math.min(first.sentences, second.sentences),
  };
}

/** "8 words", "1 word and 4 sentences". */
export function formatRoundCounts({ words, sentences }: RoundCounts): string {
  const parts: string[] = [];
  if (words > 0) parts.push(`${words} ${words === 1 ? "word" : "words"}`);
  if (sentences > 0) parts.push(`${sentences} ${sentences === 1 ? "sentence" : "sentences"}`);
  return parts.join(" and ") || "nothing";
}

/**
 * What a player should know about the rounds while they pick their themes. It
 * only mentions left-out items when there are any.
 */
export function describeSharedRounds(
  mine: RoundCounts,
  theirs: RoundCounts,
  theirName: string
): { canPlay: boolean; text: string } {
  if (getTotalRounds(mine) === 0) {
    return { canPlay: false, text: `${theirName} brings ${formatRoundCounts(theirs)}. What do you bring?` };
  }
  const total = getTotalRounds(getSharedRounds(mine, theirs));
  if (total === 0) {
    const kind = theirs.words > 0 ? "word" : "sentence";
    return {
      canPlay: false,
      text: `${theirName} only brings ${kind}s, so pick a ${kind} theme to play together.`,
    };
  }
  const rounds = `${total} ${total === 1 ? "round" : "rounds"} each.`;
  for (const kind of ["words", "sentences"] as const) {
    if (mine[kind] > 0 && theirs[kind] === 0) {
      return { canPlay: true, text: `${rounds} ${theirName} brings no ${kind}, so yours are left out.` };
    }
    if (theirs[kind] > 0 && mine[kind] === 0) {
      return { canPlay: true, text: `${rounds} You bring no ${kind}, so theirs are left out.` };
    }
  }
  const leavesMineOut = getTotalRounds(mine) > total;
  const leavesTheirsOut = getTotalRounds(theirs) > total;
  if (leavesMineOut && leavesTheirsOut) {
    return { canPlay: true, text: `${rounds} Some of yours and some of theirs are left out to keep it even.` };
  }
  if (leavesMineOut) {
    return { canPlay: true, text: `${rounds} You bring more, so a random ${total} of yours are used.` };
  }
  if (leavesTheirsOut) {
    return { canPlay: true, text: `${rounds} ${theirName} brings more, so a random ${total} of theirs are used.` };
  }
  return { canPlay: true, text: rounds };
}
