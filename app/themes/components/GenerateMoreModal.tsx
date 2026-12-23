"use client";

import { SENTENCE_GENERATE_MORE_PICK_AND_PRUNE_ROUND_COUNT } from "@/lib/themes/sentenceConstants";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { GENERATE_MORE_PICK_AND_PRUNE_WORD_COUNT } from "../constants";
import { GenerationModal } from "./GenerationModal";

interface GenerateMoreModalProps {
  contentType: "word" | "sentence";
  isOpen: boolean;
  themeName: string;
  isGenerating: boolean;
  error: string | null;
  onGenerate: () => void;
  onClose: () => void;
}

/** Asks for extra words or sentences for an existing theme, to review before adding. */
export function GenerateMoreModal({
  contentType,
  isOpen,
  themeName,
  isGenerating,
  error,
  onGenerate,
  onClose,
}: GenerateMoreModalProps) {
  const colors = useAppearanceColors();
  if (!isOpen) return null;

  const copy =
    contentType === "word"
      ? {
          title: "Generate More Words",
          description: `Generate ${GENERATE_MORE_PICK_AND_PRUNE_WORD_COUNT} new unique words for "${themeName}", then review which ones to keep.`,
          busyMessage: `Generating ${GENERATE_MORE_PICK_AND_PRUNE_WORD_COUNT} words for Pick & Prune... This may take a moment.`,
          submitVariant: "primary" as const,
          dataTestIdBase: "theme-generate-more",
        }
      : {
          title: "Generate more sentences",
          description: `Generate ${SENTENCE_GENERATE_MORE_PICK_AND_PRUNE_ROUND_COUNT} new sentence rounds for "${themeName}". Review them before they are added. New rounds avoid duplicating existing kept sentences.`,
          busyMessage: `Generating ${SENTENCE_GENERATE_MORE_PICK_AND_PRUNE_ROUND_COUNT} more sentences...`,
          submitVariant: "cta" as const,
          dataTestIdBase: "sentence-generate-more",
        };

  return (
    <GenerationModal
      title={copy.title}
      submitLabel="Generate"
      busyLabel="Generating..."
      busyMessage={copy.busyMessage}
      isBusy={isGenerating}
      submitVariant={copy.submitVariant}
      error={error}
      onSubmit={onGenerate}
      onClose={onClose}
      dataTestIdBase={copy.dataTestIdBase}
    >
      <p
        className={`text-sm ${contentType === "word" ? "text-center" : ""}`}
        style={{ color: colors.text.muted }}
      >
        {copy.description}
      </p>
    </GenerationModal>
  );
}
