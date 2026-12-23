"use client";

import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import {
  SENTENCE_DISTRACTOR_COUNT,
  SENTENCE_WORD_MEANING_PLACEHOLDER,
} from "@/lib/themes/sentenceConstants";
import {
  normalizeSentenceFreeWordPositions,
  normalizeSentenceWordMeanings,
  tokenizeSpanishSentence,
} from "@/lib/themes/sentenceValidation";
import type { SentenceRoundInput } from "@/lib/themes/sentenceTypes";
import {
  EditTextLabel,
  editTextClassName,
  getEditTextStyle,
  getSpanishStageStyle,
  ThemeItemCard,
  ThemeItemPromptField,
  ThemeItemWrongField,
} from "./ThemeItemCard";

export type SentenceRoundField = "english" | "spanish" | "distractor";

export interface SentenceRowIssues {
  isDuplicate: boolean;
  englishHasIssue: boolean;
  spanishHasIssue: boolean;
  distractorHasIssue: Set<number>;
  /** Short message displayed at the card top + bottom strip. */
  issueMessage: string | null;
}

interface SentenceRoundCardProps {
  round: SentenceRoundInput;
  index: number;
  issues: SentenceRowIssues;
  canEdit: boolean;
  isPlaying: boolean;
  onEditField: (roundIndex: number, field: SentenceRoundField, distractorIndex?: number) => void;
  onToggleFreeWord: (roundIndex: number, tokenIndex: number) => void;
  onDeleteRound: (index: number) => void;
  onPlaySentenceTTS?: (
    roundIndex: number,
    spanishSentence: string,
    storageId?: SentenceRoundInput["ttsStorageId"],
  ) => void;
}

export function SentenceRoundCard({
  round,
  index,
  issues,
  canEdit,
  isPlaying,
  onEditField,
  onToggleFreeWord,
  onDeleteRound,
  onPlaySentenceTTS,
}: SentenceRoundCardProps) {
  const dataTestIdBase = `sentence-round-${index}`;

  return (
    <ThemeItemCard
      itemLabel="Sentence"
      index={index}
      hasIssue={hasSentenceRowIssues(issues)}
      issueMessage={issues.issueMessage}
      canEdit={canEdit}
      hasAudio={!!round.ttsStorageId}
      isPlaying={isPlaying}
      onPlay={() => onPlaySentenceTTS?.(index, round.spanishSentence, round.ttsStorageId)}
      onDelete={() => onDeleteRound(index)}
      dataTestId={`sentence-round-card-${index}`}
      dataTestIdBase={dataTestIdBase}
    >
      <ThemeItemPromptField
        label="English"
        value={round.englishPrompt}
        isInvalid={issues.englishHasIssue}
        canEdit={canEdit}
        onEdit={() => onEditField(index, "english")}
        dataTestId={`${dataTestIdBase}-english`}
      />

      <SentenceSpanishStage
        round={round}
        isInvalid={issues.spanishHasIssue}
        canEdit={canEdit}
        onEdit={() => onEditField(index, "spanish")}
        onToggleFreeWord={(tokenIndex) => onToggleFreeWord(index, tokenIndex)}
        dataTestIdBase={dataTestIdBase}
      />

      <div className="grid grid-cols-3 gap-2">
        {/* Always the full number of tiles, also when a row has fewer distractors. */}
        {Array.from({ length: SENTENCE_DISTRACTOR_COUNT }, (_, distractorIndex) => (
          <ThemeItemWrongField
            key={distractorIndex}
            label={`Distractor ${distractorIndex + 1}`}
            value={round.distractors[distractorIndex] ?? ""}
            isInvalid={issues.distractorHasIssue.has(distractorIndex)}
            canEdit={canEdit}
            onEdit={() => onEditField(index, "distractor", distractorIndex)}
            dataTestId={`${dataTestIdBase}-distractor-${distractorIndex}`}
          />
        ))}
      </div>
    </ThemeItemCard>
  );
}

/** The Spanish sentence word by word; tapping a word keeps its translation visible in play. */
function SentenceSpanishStage({
  round,
  isInvalid,
  canEdit,
  onEdit,
  onToggleFreeWord,
  dataTestIdBase,
}: {
  round: SentenceRoundInput;
  isInvalid: boolean;
  canEdit: boolean;
  onEdit: () => void;
  onToggleFreeWord: (tokenIndex: number) => void;
  dataTestIdBase: string;
}) {
  const colors = useAppearanceColors();
  const spanishTokens = tokenizeSpanishSentence(round.spanishSentence);
  const wordMeanings = normalizeSentenceWordMeanings(round.spanishSentence, round.wordMeanings);
  const freeWordPositions = new Set(
    normalizeSentenceFreeWordPositions(round.spanishSentence, round.freeWordPositions),
  );

  return (
    <div
      className="mb-3 rounded-[18px] border-2 px-3 pt-2 pb-3.5"
      style={getSpanishStageStyle(colors, isInvalid)}
      data-testid={`${dataTestIdBase}-free-words`}
    >
      <div className="flex items-center justify-end gap-2 flex-wrap">
        <span
          className="mr-auto text-[10px] uppercase tracking-wider font-semibold"
          style={{ color: isInvalid ? colors.status.danger.light : colors.secondary.dark }}
        >
          Spanish
        </span>
        {canEdit && spanishTokens.length > 0 && (
          <span
            className="inline-flex items-center gap-1 text-[11px] font-medium"
            style={{ color: colors.text.muted }}
          >
            <svg
              className="w-3 h-3 opacity-70"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M11 3a1 1 0 10-2 0v1a1 1 0 102 0V3zM10 18a6 6 0 100-12 6 6 0 000 12z" />
            </svg>
            Tap a word to keep it translated
          </span>
        )}
        {canEdit && (
          <button
            type="button"
            onClick={onEdit}
            data-invalid={isInvalid}
            className={`${editTextClassName} transition hover:brightness-110`}
            style={getEditTextStyle(colors)}
            data-testid={`${dataTestIdBase}-spanish`}
          >
            <EditTextLabel />
          </button>
        )}
      </div>

      {spanishTokens.length > 0 ? (
        <div className="flex flex-wrap justify-center items-end gap-x-3.5 gap-y-2 mt-4 pb-1">
          {spanishTokens.map((token, tokenIndex) => (
            <SpanishWord
              key={`${token}-${tokenIndex}`}
              token={token}
              freeMeaning={
                freeWordPositions.has(tokenIndex)
                  ? (wordMeanings[tokenIndex] ?? SENTENCE_WORD_MEANING_PLACEHOLDER)
                  : null
              }
              canEdit={canEdit}
              onToggle={() => onToggleFreeWord(tokenIndex)}
              dataTestId={`${dataTestIdBase}-free-word-${tokenIndex}`}
            />
          ))}
        </div>
      ) : (
        <div className="mt-3 text-center text-sm" style={{ color: colors.text.muted }}>
          {canEdit ? "Tap “Edit text” to add a Spanish sentence" : "—"}
        </div>
      )}
    </div>
  );
}

function SpanishWord({
  token,
  freeMeaning,
  canEdit,
  onToggle,
  dataTestId,
}: {
  token: string;
  /** The translation shown above a free word; null for a word the player has to know. */
  freeMeaning: string | null;
  canEdit: boolean;
  onToggle: () => void;
  dataTestId: string;
}) {
  const colors = useAppearanceColors();

  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={!canEdit}
      className="relative px-[3px] pt-5 pb-1.5 text-[26px] leading-none font-semibold transition hover:brightness-110 disabled:cursor-default"
      style={
        freeMeaning === null
          ? { color: colors.text.DEFAULT, borderBottom: `2px dotted ${colors.text.muted}` }
          : {
              color: colors.text.DEFAULT,
              backgroundColor: colors.background.elevated,
              borderBottom: `3px solid ${colors.secondary.dark}`,
              borderRadius: "9px 9px 0 0",
              boxShadow: "0 3px 8px rgba(0,0,0,0.10)",
            }
      }
      data-testid={dataTestId}
    >
      {freeMeaning !== null && (
        <span
          className="absolute left-1/2 top-0 max-w-32 -translate-x-1/2 -translate-y-full truncate text-sm font-extrabold whitespace-nowrap"
          style={{ color: colors.secondary.dark }}
          data-testid={`${dataTestId}-meaning`}
        >
          {freeMeaning}
        </span>
      )}
      {token}
    </button>
  );
}

function hasSentenceRowIssues(issues: SentenceRowIssues): boolean {
  return (
    issues.englishHasIssue ||
    issues.spanishHasIssue ||
    issues.distractorHasIssue.size > 0 ||
    issues.isDuplicate
  );
}
