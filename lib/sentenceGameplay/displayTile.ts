/**
 * How sentence tiles look before the round is answered.
 *
 * Raw tokens leak the answer order: the sentence-initial word is the only
 * capitalized one, and the final word is the only one carrying `.`/`?`/`!` (or a
 * leading `¿`/`¡`). Casing is settled once, when the tile pool is built, because
 * only then is the token's position known. The edge punctuation stays on the
 * stored tile and is stripped for display. Matching ignores case and runs on the
 * raw token, so neither affects correctness.
 */

import { LEARNING_LANGUAGE_CONFIG, type LearningLanguage } from "../languages";

function lowercaseFirstLetter(token: string): string {
  return token.replace(/\p{L}/u, (letter) => letter.toLowerCase());
}

/**
 * The casing a token has on its tile. German nouns keep their capital, which is
 * part of their spelling, so there only the sentence-opening word is lowered.
 * `tokenIndex` is null for a distractor.
 */
export function caseSentenceTile(
  token: string,
  tokenIndex: number | null,
  language: LearningLanguage
): string {
  if (LEARNING_LANGUAGE_CONFIG[language].capitalizesNouns && tokenIndex !== 0) return token;
  return lowercaseFirstLetter(token);
}

/** Strip the sentence marks that would give the first or last tile away. */
export function formatSentenceTileForDisplay(tile: string): string {
  return tile.replace(/^[¿¡]+/, "").replace(/[.!?…]+$/, "");
}

/**
 * One Tailwind font-size class for an entire tile pool, sized to the longest
 * token so every tile shares the same size. This keeps the 2-column grid clean
 * (uniform tiles, never a mix of sizes) while letting a long word still sit on
 * a single line instead of wrapping. The pool steps down a notch only when it
 * contains a long word; short rounds keep the default `text-lg`.
 *
 * Tiers are calibrated for the ~half-width tile on a narrow phone. Length is
 * measured on the display string (after edge punctuation is stripped) so it
 * matches what's actually rendered. Tokens are capped at
 * `SENTENCE_TARGET_TOKEN_MAX_LENGTH` (32), and everyday words top out
 * around 16 chars (a German compound a little more), so the shrink stays small
 * and readable in practice.
 */
export function getSentenceTilePoolFontSizeClass(tiles: readonly string[]): string {
  const longest = tiles.reduce((max, tile) => {
    const length = formatSentenceTileForDisplay(tile).length;
    return length > max ? length : max;
  }, 0);

  if (longest <= 10) return "text-lg";
  if (longest <= 14) return "text-base";
  if (longest <= 18) return "text-sm";
  return "text-xs";
}
