"use client";

import { useMemo } from "react";
import type { SentenceRoundInput } from "@/lib/themes/sentenceTypes";
import { analyzeSentenceThemeIssues } from "@/lib/themes/themeUiValidation";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { SentenceRoundCard, type SentenceRowIssues } from "./SentenceRoundCard";
import { ThemeDetailHeader } from "./ThemeDetailHeader";
import { ThemeActionDock } from "./ThemeActionDock";
import { ThemeLanguageBar, type ThemeLanguageBarProps } from "./ThemeLanguageBar";
import type { SentenceRoundField } from "./SentenceRoundCard";

export type SentenceThemeDetailTheme = {
  name: string;
  description: string;
  rounds: SentenceRoundInput[];
  visibility?: "private" | "shared";
  friendsCanEdit?: boolean;
  ownerNickname?: string;
  ownerDiscriminator?: number;
  isOwner: boolean;
  canEdit: boolean;
};

interface SentenceThemeDetailProps {
  theme: SentenceThemeDetailTheme;
  localRounds: SentenceRoundInput[];
  languageBar: ThemeLanguageBarProps;
  onThemeNameChange: (name: string) => void;
  onDeleteRound: (index: number) => void;
  onEditField: (roundIndex: number, field: SentenceRoundField, distractorIndex?: number) => void;
  onToggleFreeWord: (roundIndex: number, tokenIndex: number) => void;
  onSave: () => void;
  onCancel: () => void;
  isSaving?: boolean;
  onOpenAddRound: () => void;
  onOpenGenerateMore: () => void;
  visibility?: "private" | "shared";
  isUpdatingVisibility?: boolean;
  onVisibilityChange?: (visibility: "private" | "shared") => void;
  friendsCanEdit?: boolean;
  isUpdatingFriendsCanEdit?: boolean;
  onFriendsCanEditChange?: (canEdit: boolean) => void;
  // Theme-level TTS generation + per-row playback
  isGeneratingTTS?: boolean;
  isTTSUpToDate?: boolean;
  onGenerateTTS?: () => void;
  playingRoundKey?: string | null;
  onPlaySentenceTTS?: (
    roundIndex: number,
    targetSentence: string,
    storageId?: SentenceRoundInput["ttsStorageId"]
  ) => void;
}

export function SentenceThemeDetail({
  theme,
  localRounds,
  languageBar,
  onThemeNameChange,
  onDeleteRound,
  onEditField,
  onToggleFreeWord,
  onSave,
  onCancel,
  isSaving = false,
  onOpenAddRound,
  onOpenGenerateMore,
  visibility,
  isUpdatingVisibility,
  onVisibilityChange,
  friendsCanEdit,
  isUpdatingFriendsCanEdit,
  onFriendsCanEditChange,
  isGeneratingTTS = false,
  isTTSUpToDate = true,
  onGenerateTTS,
  playingRoundKey = null,
  onPlaySentenceTTS,
}: SentenceThemeDetailProps) {
  const colors = useAppearanceColors();
  const isOwner = theme.isOwner;
  const canEdit = theme.canEdit;
  const ownerDisplay = theme.ownerNickname && theme.ownerDiscriminator
    ? `${theme.ownerNickname}#${theme.ownerDiscriminator}`
    : null;

  const { perRound, hasAnyIssues } = useMemo(() => {
    return analyzeSentenceThemeIssues(localRounds);
  }, [localRounds]);

  const issuesByIndex = useMemo(() => {
    const map = new Map<number, SentenceRowIssues>();
    localRounds.forEach((_round, index) => {
      // The analyzer only stores rows with issues; missing rows are clean.
      map.set(index, perRound.get(index) ?? {
        isDuplicate: false,
        englishHasIssue: false,
        targetSentenceHasIssue: false,
        distractorHasIssue: new Set<number>(),
        issueMessage: null,
      });
    });
    return map;
  }, [localRounds, perRound]);

  const isSaveDisabled = hasAnyIssues || isSaving || localRounds.length === 0;

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col">
      <ThemeDetailHeader
        contentType="sentence"
        themeName={theme.name}
        isOwner={isOwner}
        canEdit={canEdit}
        ownerDisplay={ownerDisplay}
        onThemeNameChange={onThemeNameChange}
        onOpenAddItem={onOpenAddRound}
        onOpenGenerateMore={onOpenGenerateMore}
        visibility={visibility}
        isUpdatingVisibility={isUpdatingVisibility}
        onVisibilityChange={onVisibilityChange}
        friendsCanEdit={friendsCanEdit}
        isUpdatingFriendsCanEdit={isUpdatingFriendsCanEdit}
        onFriendsCanEditChange={onFriendsCanEditChange}
        isGeneratingTTS={isGeneratingTTS}
        isTTSUpToDate={isTTSUpToDate}
        onGenerateTTS={localRounds.length > 0 ? onGenerateTTS : undefined}
      />

      <ThemeLanguageBar {...languageBar} />

      <div className="flex-1 min-h-0 flex flex-col">
        {localRounds.length > 0 && (
          <div
            className="flex-1 min-h-0 rounded-3xl border-2 p-4 overflow-y-auto backdrop-blur-sm animate-slide-up delay-100"
            style={{
              backgroundColor: colors.background.elevated,
              borderColor: colors.primary.dark,
              boxShadow: `0 20px 60px ${colors.primary.glow}`,
            }}
          >
            <div className="flex flex-col gap-4">
              {localRounds.map((round, index) => {
                const issues = issuesByIndex.get(index);
                if (!issues) return null;
                return (
                  <SentenceRoundCard
                    key={index}
                    round={round}
                    language={languageBar.language}
                    index={index}
                    issues={issues}
                    canEdit={canEdit}
                    playingRoundKey={playingRoundKey}
                    onEditField={onEditField}
                    onToggleFreeWord={onToggleFreeWord}
                    onDeleteRound={onDeleteRound}
                    onPlaySentenceTTS={onPlaySentenceTTS}
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>

      <ThemeActionDock
        canEdit={canEdit}
        isSaving={isSaving}
        isSaveDisabled={isSaveDisabled}
        hasThemeIssues={hasAnyIssues}
        onSave={onSave}
        onCancel={onCancel}
      />
    </div>
  );
}
