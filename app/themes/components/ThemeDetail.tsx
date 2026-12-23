"use client";

import { useMemo } from "react";
import type { WordEntry } from "@/lib/types";
import { analyzeThemeIssues, getThemeRepairIssueForFlags } from "@/lib/themes/themeUiValidation";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import type { FieldType, WordType } from "../constants";
import { wordTypeAllowsCorrectAnswerMarker } from "../constants";
import { type EditableTheme, ThemeDetailFrame, type ThemeEditorProps } from "./ThemeDetailFrame";
import { type RowIssues, ThemeWordCard } from "./ThemeWordCard";

export interface ThemeDetailTheme extends EditableTheme {
  wordType: WordType;
}

interface ThemeDetailProps extends ThemeEditorProps {
  theme: ThemeDetailTheme;
  localWords: WordEntry[];
  onDeleteWord: (index: number) => void;
  onEditWord: (wordIndex: number, field: FieldType, wrongIndex?: number) => void;
  onOpenAddWord: () => void;
  playingIndex: number | null;
  onPlayWordTTS?: (wordIndex: number, answer: string, storageId?: WordEntry["ttsStorageId"]) => void;
}

export function ThemeDetail({
  theme,
  localWords,
  onDeleteWord,
  onEditWord,
  onOpenAddWord,
  playingIndex,
  onPlayWordTTS,
  ...editorProps
}: ThemeDetailProps) {
  const colors = useAppearanceColors();

  const { rowIssues, hasIssues } = useMemo(() => {
    const analysis = analyzeThemeIssues(localWords);
    return {
      hasIssues: analysis.repairIssue !== null,
      rowIssues: localWords.map((_word, index): RowIssues => {
        const wordIssues = analysis.wordIssues.get(index);
        const isDuplicate = analysis.duplicateWordIndices.has(index);
        const duplicateWrongIndices = wordIssues?.duplicateWrongAnswerIndices ?? new Set();
        const wrongMatchesAnswerIndices = wordIssues?.wrongMatchingAnswerIndices ?? new Set();
        return {
          isDuplicate,
          duplicateWrongIndices,
          wrongMatchesAnswerIndices,
          repairIssue: getThemeRepairIssueForFlags({
            hasDuplicateWord: isDuplicate,
            wrongMatchesAnswer: wrongMatchesAnswerIndices.size > 0,
            hasDuplicateWrongAnswers: duplicateWrongIndices.size > 0,
          }),
        };
      }),
    };
  }, [localWords]);

  return (
    <ThemeDetailFrame
      {...editorProps}
      theme={theme}
      contentType="word"
      onOpenAddItem={onOpenAddWord}
      isSaveDisabled={hasIssues}
      hasIssues={hasIssues}
    >
      {wordTypeAllowsCorrectAnswerMarker(theme.wordType) && (
        <div className="text-xs mb-4 px-1" style={{ color: colors.text.muted }}>
          <span className="font-medium" style={{ color: colors.status.warning.light }}>
            (Irr)
          </span>{" "}
          = Irregular verb
        </div>
      )}

      <div className="flex flex-col gap-4">
        {localWords.map((word, index) => (
          <ThemeWordCard
            key={index}
            word={word}
            index={index}
            issues={rowIssues[index]}
            canEdit={theme.canEdit}
            isPlaying={playingIndex === index}
            onEditWord={onEditWord}
            onDeleteWord={onDeleteWord}
            onPlayWordTTS={onPlayWordTTS}
          />
        ))}
      </div>
    </ThemeDetailFrame>
  );
}
