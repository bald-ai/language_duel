"use client";

import { SENTENCE_ENGLISH_PROMPT_MAX_LENGTH } from "@/lib/themes/sentenceConstants";
import { GenerationModal } from "./GenerationModal";
import { LimitedTextField } from "./LimitedTextField";

interface AddSentenceModalProps {
  isOpen: boolean;
  englishPrompt: string;
  isAdding: boolean;
  error: string | null;
  onPromptChange: (value: string) => void;
  onAdd: () => void;
  onClose: () => void;
}

export function AddSentenceModal({
  isOpen,
  englishPrompt,
  isAdding,
  error,
  onPromptChange,
  onAdd,
  onClose,
}: AddSentenceModalProps) {
  if (!isOpen) return null;

  return (
    <GenerationModal
      title="Add New Sentence"
      submitLabel="Add"
      busyLabel="Adding..."
      busyMessage="Generating Spanish sentence, word meanings, and distractors..."
      isBusy={isAdding}
      canSubmit={!!englishPrompt.trim()}
      error={error}
      onSubmit={onAdd}
      onClose={onClose}
      dataTestIdBase="theme-add-sentence"
    >
      <LimitedTextField
        label="English Sentence"
        value={englishPrompt}
        onChange={onPromptChange}
        placeholder="Enter an English sentence..."
        rows={3}
        maxLength={SENTENCE_ENGLISH_PROMPT_MAX_LENGTH}
        disabled={isAdding}
        autoFocus
        dataTestId="theme-add-sentence-input"
      />
    </GenerationModal>
  );
}
