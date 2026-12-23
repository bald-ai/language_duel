/**
 * Pure types for sentence themes. Sentence themes are the second theme content
 * type alongside word themes (see `wordTypes.ts`). A sentence round is the
 * editable source the user authors: an English prompt, the canonical
 * sentence in the learning language, per-word English meanings, free-word picks, and 3 single-word
 * distractors. Gameplay tokenizes the target sentence on whitespace to build
 * the tile pool.
 */

import type { Id } from "../types";

/**
 * The editable source for one sentence round. Stored on `themes.sentenceRounds`
 * for sentence themes and on the weekly-goal snapshot. Not the gameplay-ready
 * shape — see `lib/sentenceGameplay/types.ts` for the play-time view.
 */
export interface SentenceRoundInput {
  englishPrompt: string;
  targetSentence: string;
  /**
   * One short English meaning per target-sentence token, aligned to
   * `tokenizeTargetSentence(targetSentence)`. Create/update normalizes
   * missing or blank entries to a placeholder while async generation
   * refreshes better in-context meanings.
   */
  wordMeanings?: string[];
  /**
   * Token indices the author gives away for learners. Repeated matching tokens
   * in one sentence are normalized as a group.
   */
  freeWordPositions?: number[];
  distractors: string[];
  /**
   * Pre-generated TTS audio for the canonical `targetSentence` (theme editor
   * only). Optional and absent until the user generates audio. Never carried
   * onto session items — gameplay derives its tile pool from the sentence text.
   */
  ttsStorageId?: Id<"_storage">;
}

/** Two theme content types: word themes and sentence themes. */
export const THEME_CONTENT_TYPES = ["word", "sentence"] as const;
export type ThemeContentType = (typeof THEME_CONTENT_TYPES)[number];
