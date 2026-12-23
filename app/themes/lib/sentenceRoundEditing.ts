import type { EditedRow } from "@/lib/themes/languageVersions";
import type { SentenceRoundInput } from "@/lib/themes/sentenceTypes";
import {
  buildPlaceholderSentenceWordMeanings,
  normalizeSentenceFreeWordPositions,
  sentenceTokensChanged,
} from "@/lib/themes/sentenceValidation";

/**
 * Drop the round's `ttsStorageId` when an identity/voiced field changed, so the
 * editor stops offering stale audio before the save-time reconcile runs.
 */
function clearTtsIfChanged(
  round: EditedRow<SentenceRoundInput>,
  changed: boolean,
): EditedRow<SentenceRoundInput> {
  if (!changed || round.ttsStorageId === undefined) return round;
  const { ttsStorageId: _dropTtsStorageId, ...rest } = round;
  return rest;
}

function updateEnglishPrompt(
  round: EditedRow<SentenceRoundInput>,
  nextValue: string,
): EditedRow<SentenceRoundInput> {
  // English or target-sentence edits invalidate the audio (word-parity): drop
  // the id immediately so a stale play button isn't shown before save.
  const changed = round.englishPrompt !== nextValue;
  return clearTtsIfChanged(
    changed
      ? {
          ...round,
          englishPrompt: nextValue,
          wordMeanings: buildPlaceholderSentenceWordMeanings(
            round.targetSentence,
          ),
          freeWordPositions: normalizeSentenceFreeWordPositions(
            round.targetSentence,
            round.freeWordPositions,
          ),
        }
      : { ...round, englishPrompt: nextValue },
    changed,
  );
}
function updateTargetSentence(
  round: EditedRow<SentenceRoundInput>,
  nextValue: string,
): EditedRow<SentenceRoundInput> {
  const changed = round.targetSentence !== nextValue;
  const wordsChanged = sentenceTokensChanged(round.targetSentence, nextValue);
  return clearTtsIfChanged(
    changed
      ? {
          ...round,
          targetSentence: nextValue,
          wordMeanings: buildPlaceholderSentenceWordMeanings(nextValue),
          freeWordPositions: wordsChanged
            ? []
            : normalizeSentenceFreeWordPositions(
                nextValue,
                round.freeWordPositions,
              ),
        }
      : { ...round, targetSentence: nextValue },
    changed,
  );
}

/** Update an authored field and invalidate derived content only when its source changes. */
export function updateSentenceRoundField(
  round: EditedRow<SentenceRoundInput>,
  edit: {
    field: "english" | "target" | "distractor";
    distractorIndex?: number;
  },
  nextValue: string,
): EditedRow<SentenceRoundInput> {
  if (edit.field === "english") return updateEnglishPrompt(round, nextValue);
  if (edit.field === "target") return updateTargetSentence(round, nextValue);
  // Distractor-only edits keep the audio.
  const distractors = [...round.distractors];
  distractors[edit.distractorIndex ?? 0] = nextValue;
  return { ...round, distractors };
}
