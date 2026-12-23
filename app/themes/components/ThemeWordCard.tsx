"use client";

import type { WordEntry } from "@/lib/types";
import type { ThemeRepairIssue } from "@/lib/themes/themeUiValidation";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import type { FieldType } from "../constants";
import {
  EditTextLabel,
  editTextClassName,
  getEditTextStyle,
  getSpanishStageStyle,
  ThemeItemCard,
  ThemeItemPromptField,
  ThemeItemWrongField,
} from "./ThemeItemCard";

/** What needs repair in one word, found by `analyzeThemeIssues` in the parent. */
export interface RowIssues {
  isDuplicate: boolean;
  duplicateWrongIndices: Set<number>;
  wrongMatchesAnswerIndices: Set<number>;
  repairIssue: ThemeRepairIssue | null;
}

interface ThemeWordCardProps {
  word: WordEntry;
  index: number;
  issues: RowIssues;
  canEdit: boolean;
  isPlaying: boolean;
  onEditWord: (wordIndex: number, field: FieldType, wrongIndex?: number) => void;
  onDeleteWord: (index: number) => void;
  onPlayWordTTS?: (wordIndex: number, answer: string, storageId?: WordEntry["ttsStorageId"]) => void;
}

export function ThemeWordCard({
  word,
  index,
  issues,
  canEdit,
  isPlaying,
  onEditWord,
  onDeleteWord,
  onPlayWordTTS,
}: ThemeWordCardProps) {
  const colors = useAppearanceColors();
  const isAnswerInvalid = issues.wrongMatchesAnswerIndices.size > 0;
  const dataTestIdBase = `theme-word-${index}`;

  return (
    <ThemeItemCard
      itemLabel="Word"
      index={index}
      hasIssue={issues.repairIssue !== null}
      issueMessage={issues.repairIssue?.cardMessage ?? null}
      canEdit={canEdit}
      hasAudio={!!word.ttsStorageId}
      isPlaying={isPlaying}
      onPlay={() => onPlayWordTTS?.(index, word.answer, word.ttsStorageId)}
      onDelete={() => onDeleteWord(index)}
      dataTestId={`theme-word-card-${index}`}
      dataTestIdBase={dataTestIdBase}
    >
      <ThemeItemPromptField
        label="Word"
        value={word.word}
        isInvalid={issues.isDuplicate}
        canEdit={canEdit}
        onEdit={() => onEditWord(index, "word")}
        dataTestId={`${dataTestIdBase}-word`}
      />

      <button
        onClick={() => onEditWord(index, "answer")}
        disabled={!canEdit}
        data-invalid={isAnswerInvalid}
        className={`w-full mb-3 rounded-[18px] border-2 px-3 pt-2 pb-3.5 transition ${
          canEdit ? "cursor-pointer hover:brightness-110" : "cursor-default"
        }`}
        style={getSpanishStageStyle(colors, isAnswerInvalid)}
        data-testid={`${dataTestIdBase}-answer`}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-[10px] uppercase tracking-wider font-semibold"
            style={{ color: isAnswerInvalid ? colors.status.danger.light : colors.secondary.dark }}
          >
            Answer
          </span>
          {canEdit && (
            <span className={editTextClassName} style={getEditTextStyle(colors)}>
              <EditTextLabel />
            </span>
          )}
        </div>
        <div
          className="text-center text-2xl font-bold pt-3 pb-1 leading-tight"
          style={{ color: colors.text.DEFAULT }}
        >
          {word.answer || (
            <span className="text-base font-medium" style={{ color: colors.text.muted }}>
              —
            </span>
          )}
        </div>
      </button>

      <div className="grid grid-cols-3 gap-2">
        {word.wrongAnswers.map((wrongAnswer, wrongIndex) => (
          <ThemeItemWrongField
            key={wrongIndex}
            label={`Wrong ${wrongIndex + 1}`}
            value={wrongAnswer}
            isInvalid={
              issues.duplicateWrongIndices.has(wrongIndex) ||
              issues.wrongMatchesAnswerIndices.has(wrongIndex)
            }
            canEdit={canEdit}
            onEdit={() => onEditWord(index, "wrong", wrongIndex)}
            dataTestId={`${dataTestIdBase}-wrong-${wrongIndex}`}
          />
        ))}
      </div>
    </ThemeItemCard>
  );
}
