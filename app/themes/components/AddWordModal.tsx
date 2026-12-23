"use client";

import { THEME_WORD_INPUT_MAX_LENGTH } from "@/lib/themes/constants";
import { GenerationModal } from "./GenerationModal";
import { LimitedTextField } from "./LimitedTextField";

interface AddWordModalProps {
  isOpen: boolean;
  newWordInput: string;
  isAdding: boolean;
  error: string | null;
  onInputChange: (value: string) => void;
  onAdd: () => void;
  onClose: () => void;
}

export function AddWordModal({
  isOpen,
  newWordInput,
  isAdding,
  error,
  onInputChange,
  onAdd,
  onClose,
}: AddWordModalProps) {
  if (!isOpen) return null;
  const hasInput = !!newWordInput.trim();

  return (
    <GenerationModal
      title="Add New Word"
      submitLabel="Add"
      busyLabel="Adding..."
      busyMessage="Generating Spanish translation and wrong answers..."
      isBusy={isAdding}
      canSubmit={hasInput}
      error={error}
      onSubmit={onAdd}
      onClose={onClose}
      dataTestIdBase="theme-add-word"
    >
      <LimitedTextField
        label="English Word"
        value={newWordInput}
        onChange={onInputChange}
        placeholder="Enter an English word..."
        maxLength={THEME_WORD_INPUT_MAX_LENGTH}
        disabled={isAdding}
        autoFocus
        onEnter={hasInput ? onAdd : undefined}
        dataTestId="theme-add-word-input"
      />
    </GenerationModal>
  );
}
