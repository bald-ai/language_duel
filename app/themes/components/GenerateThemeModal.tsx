"use client";

import type { WordType } from "@/lib/themes/wordTypes";
import {
  PICK_AND_PRUNE_WORD_COUNT,
  THEME_NAME_MAX_LENGTH,
  THEME_PROMPT_MAX_LENGTH,
} from "../constants";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { GenerationModal } from "./GenerationModal";
import { LimitedTextField } from "./LimitedTextField";
import { WordTypeCarousel } from "./WordTypeCarousel";

interface GenerateThemeModalProps {
  isOpen: boolean;
  themeName: string;
  themePrompt: string;
  wordType: WordType;
  isGenerating: boolean;
  error?: string | null;
  onThemeNameChange: (name: string) => void;
  onThemePromptChange: (prompt: string) => void;
  onWordTypeChange: (wordType: WordType) => void;
  onGenerate: () => void;
  onClose: () => void;
}

export function GenerateThemeModal({
  isOpen,
  themeName,
  themePrompt,
  wordType,
  isGenerating,
  error,
  onThemeNameChange,
  onThemePromptChange,
  onWordTypeChange,
  onGenerate,
  onClose,
}: GenerateThemeModalProps) {
  const colors = useAppearanceColors();
  if (!isOpen) return null;

  return (
    <GenerationModal
      title="New Theme"
      submitLabel="Generate"
      busyLabel="Generating..."
      busyMessage={`Generating ${PICK_AND_PRUNE_WORD_COUNT} words for Pick & Prune... This may take a moment.`}
      isBusy={isGenerating}
      canSubmit={!!themeName.trim()}
      submitVariant="cta"
      error={error}
      onSubmit={onGenerate}
      onClose={onClose}
      dataTestIdBase="theme-generate"
    >
      <WordTypeCarousel value={wordType} onChange={onWordTypeChange} disabled={isGenerating} />
      <LimitedTextField
        value={themeName}
        onChange={onThemeNameChange}
        placeholder="Theme name (e.g. Kitchen)"
        maxLength={THEME_NAME_MAX_LENGTH}
        disabled={isGenerating}
        dataTestId="theme-generate-name"
      />
      <LimitedTextField
        value={themePrompt}
        onChange={onThemePromptChange}
        placeholder="Optional: Specify details (e.g. small items)"
        rows={2}
        maxLength={THEME_PROMPT_MAX_LENGTH}
        disabled={isGenerating}
        dataTestId="theme-generate-prompt"
      />
      <div
        className="rounded-xl border-2 px-4 py-3 text-sm"
        style={{
          backgroundColor: colors.background.DEFAULT,
          borderColor: colors.primary.dark,
          color: colors.text.muted,
        }}
        data-testid="theme-generate-pick-prune-summary"
      >
        Generate {PICK_AND_PRUNE_WORD_COUNT} words, then keep the useful ones before the draft opens.
      </div>
    </GenerationModal>
  );
}
