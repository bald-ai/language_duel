"use client";

import { useState } from "react";
import {
  THEME_NAME_MAX_LENGTH,
  THEME_PROMPT_MAX_LENGTH,
} from "../constants";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { GenerationModal } from "./GenerationModal";
import { LimitedTextField } from "./LimitedTextField";
import {
  DEFAULT_SENTENCE_GENERATION_ROUND_COUNT,
  SENTENCE_MAX_GENERATION_ROUND_COUNT,
  SENTENCE_MIN_GENERATION_ROUND_COUNT,
} from "@/lib/themes/sentenceConstants";

interface GenerateSentenceThemeModalProps {
  isOpen: boolean;
  isGenerating: boolean;
  error: string | null;
  onClose: () => void;
  onGenerate: (params: {
    themeName: string;
    themePrompt: string;
    targetRoundCount: number;
  }) => void;
}

/** Asks for a new sentence theme. It always generates extra, to prune before saving. */
export function GenerateSentenceThemeModal({
  isOpen,
  isGenerating,
  error,
  onClose,
  onGenerate,
}: GenerateSentenceThemeModalProps) {
  const colors = useAppearanceColors();
  const [themeName, setThemeName] = useState("");
  const [themePrompt, setThemePrompt] = useState("");
  const [targetRoundCount, setTargetRoundCount] = useState(
    DEFAULT_SENTENCE_GENERATION_ROUND_COUNT
  );

  // Twice the target, so there is something to prune.
  const generationRoundCount = targetRoundCount * 2;

  if (!isOpen) return null;

  return (
    <GenerationModal
      title="New Sentence Theme"
      submitLabel="Generate"
      busyLabel="Generating..."
      busyMessage={`Generating ${generationRoundCount} sentences. This may take a moment.`}
      isBusy={isGenerating}
      canSubmit={!!themeName.trim()}
      submitVariant="cta"
      error={error}
      onSubmit={() => onGenerate({ themeName, themePrompt, targetRoundCount })}
      onClose={onClose}
      dataTestIdBase="sentence-theme-generate"
    >
      <LimitedTextField
        value={themeName}
        onChange={setThemeName}
        placeholder="Theme name (e.g. Ordering coffee)"
        maxLength={THEME_NAME_MAX_LENGTH}
        disabled={isGenerating}
        dataTestId="sentence-theme-generate-name"
      />
      <LimitedTextField
        value={themePrompt}
        onChange={setThemePrompt}
        placeholder="Optional: tone / context / target grammar"
        rows={2}
        maxLength={THEME_PROMPT_MAX_LENGTH}
        disabled={isGenerating}
        dataTestId="sentence-theme-generate-prompt"
      />
      <div>
        <label
          htmlFor="sentence-theme-generate-round-count"
          className="block text-sm font-medium mb-2"
          style={{ color: colors.text.DEFAULT }}
        >
          Target rounds ({SENTENCE_MIN_GENERATION_ROUND_COUNT}-{SENTENCE_MAX_GENERATION_ROUND_COUNT})
        </label>
        <div className="flex items-center gap-4">
          <input
            id="sentence-theme-generate-round-count"
            type="range"
            min={SENTENCE_MIN_GENERATION_ROUND_COUNT}
            max={SENTENCE_MAX_GENERATION_ROUND_COUNT}
            value={targetRoundCount}
            onChange={(event) =>
              setTargetRoundCount(Number.parseInt(event.target.value, 10))
            }
            className="flex-1 h-2 rounded-lg appearance-none cursor-pointer"
            style={{ backgroundColor: colors.primary.dark }}
            disabled={isGenerating}
            data-testid="sentence-theme-generate-round-count"
          />
          <span
            className="w-8 text-center text-xl font-bold shrink-0"
            style={{ color: colors.text.DEFAULT }}
          >
            {targetRoundCount}
          </span>
        </div>
      </div>

      <div className="text-xs" style={{ color: colors.text.muted }}>
        We&apos;ll generate {generationRoundCount} short Spanish sentences (target {targetRoundCount} kept). Edit any field before saving.
      </div>
    </GenerationModal>
  );
}
