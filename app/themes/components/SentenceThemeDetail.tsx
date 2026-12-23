"use client";

import { useMemo } from "react";
import type { SentenceRoundInput } from "@/lib/themes/sentenceTypes";
import { analyzeSentenceThemeIssues } from "@/lib/themes/themeUiValidation";
import {
  SentenceRoundCard,
  type SentenceRoundField,
  type SentenceRowIssues,
} from "./SentenceRoundCard";
import { type EditableTheme, ThemeDetailFrame, type ThemeEditorProps } from "./ThemeDetailFrame";

interface SentenceThemeDetailProps extends ThemeEditorProps {
  theme: EditableTheme;
  localRounds: SentenceRoundInput[];
  onDeleteRound: (index: number) => void;
  onEditField: (roundIndex: number, field: SentenceRoundField, distractorIndex?: number) => void;
  onToggleFreeWord: (roundIndex: number, tokenIndex: number) => void;
  onOpenAddRound: () => void;
  playingIndex: number | null;
  onPlaySentenceTTS?: (
    roundIndex: number,
    spanishSentence: string,
    storageId?: SentenceRoundInput["ttsStorageId"],
  ) => void;
}

const NO_ISSUES: SentenceRowIssues = {
  isDuplicate: false,
  englishHasIssue: false,
  spanishHasIssue: false,
  distractorHasIssue: new Set(),
  issueMessage: null,
};

export function SentenceThemeDetail({
  theme,
  localRounds,
  onDeleteRound,
  onEditField,
  onToggleFreeWord,
  onOpenAddRound,
  playingIndex,
  onPlaySentenceTTS,
  ...editorProps
}: SentenceThemeDetailProps) {
  const { perRound, hasAnyIssues } = useMemo(
    () => analyzeSentenceThemeIssues(localRounds),
    [localRounds],
  );

  return (
    <ThemeDetailFrame
      {...editorProps}
      theme={theme}
      contentType="sentence"
      onOpenAddItem={onOpenAddRound}
      isSaveDisabled={hasAnyIssues || localRounds.length === 0}
      hasIssues={hasAnyIssues}
    >
      <div className="flex flex-col gap-4">
        {localRounds.map((round, index) => (
          <SentenceRoundCard
            key={index}
            round={round}
            index={index}
            issues={perRound.get(index) ?? NO_ISSUES}
            canEdit={theme.canEdit}
            isPlaying={playingIndex === index}
            onEditField={onEditField}
            onToggleFreeWord={onToggleFreeWord}
            onDeleteRound={onDeleteRound}
            onPlaySentenceTTS={onPlaySentenceTTS}
          />
        ))}
      </div>
    </ThemeDetailFrame>
  );
}
