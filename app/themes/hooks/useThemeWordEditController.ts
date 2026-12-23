import type { Dispatch, SetStateAction } from "react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/errors";
import { buildFieldSummary } from "@/lib/generate/prompts";
import type { WordEntry } from "@/lib/types";
import {
  LLM_FIELD_REGEN_CREDITS,
  LLM_SINGLE_WORD_REGEN_CREDITS,
} from "@/lib/credits/constants";
import {
  applyGeneratedWordEdit,
  applyManualWordEdit,
  applyRegeneratedManualWord,
  getWordFieldValue,
} from "@/lib/themes/wordEditing";
import { VIEW_MODES, type FieldType, type ViewMode, type WordType } from "../constants";
import type { ThemeDetailTheme } from "../components/ThemeDetail";
import { useLlmCreditGuard } from "./useLlmCreditGuard";
import { useWordEditor } from "./useWordEditor";

interface UseThemeWordEditControllerParams {
  selectedTheme: ThemeDetailTheme | null;
  selectedWordType: WordType;
  localWords: WordEntry[];
  setLocalWords: Dispatch<SetStateAction<WordEntry[]>>;
  setViewMode: Dispatch<SetStateAction<ViewMode>>;
}

/** Edits one field of one word, by hand or with AI, and writes the result to the open theme. */
export function useThemeWordEditController({
  selectedTheme,
  selectedWordType,
  localWords,
  setLocalWords,
  setViewMode,
}: UseThemeWordEditControllerParams) {
  const wordEditor = useWordEditor();
  const canAfford = useLlmCreditGuard();
  const { editingWordIndex, editingField, editingWrongIndex } = wordEditor;

  const handleEditWord = (wordIndex: number, field: FieldType, wrongIndex?: number) => {
    const word = localWords[wordIndex];
    if (selectedTheme?.canEdit === false || !word) return;
    wordEditor.startEdit(wordIndex, field, getWordFieldValue(word, field, wrongIndex), wrongIndex);
    setViewMode(VIEW_MODES.EDIT_WORD);
  };

  /** Stores the edited word and returns to the theme. */
  const finishEdit = (update: (previousWord: WordEntry) => WordEntry) => {
    setLocalWords((words) =>
      words.map((word, index) => (index === editingWordIndex ? update(word) : word)),
    );
    setViewMode(VIEW_MODES.DETAIL);
    wordEditor.reset();
  };

  const generateField = async (
    generate: typeof wordEditor.generate | typeof wordEditor.regenerate,
    failureMessage: string,
  ) => {
    if (editingWordIndex === null || !selectedTheme) return;
    if (!canAfford(LLM_FIELD_REGEN_CREDITS, "Please sign in to regenerate fields.")) return;

    const otherWords = localWords
      .filter((_, index) => index !== editingWordIndex)
      .map((word) => word.word);
    try {
      await generate(selectedTheme.name, selectedWordType, localWords[editingWordIndex], otherWords);
    } catch (error) {
      toast.error(getErrorMessage(error, failureMessage));
    }
  };

  const handleAcceptGenerated = () => {
    if (!editingField) return;
    finishEdit((previousWord) =>
      applyGeneratedWordEdit({
        previousWord,
        field: editingField,
        generatedValue: wordEditor.generatedValue,
        generatedWordData: wordEditor.generatedWordData,
        wrongIndex: editingWrongIndex,
      }),
    );
  };

  const saveManualValue = (field: FieldType, manualValue: string) =>
    finishEdit((previousWord) =>
      applyManualWordEdit({ previousWord, field, manualValue, wrongIndex: editingWrongIndex }),
    );

  const handleSaveManual = () => {
    if (!editingField) return;
    const { manualValue, oldValue } = wordEditor;
    if (editingField === "word" && manualValue.trim() !== oldValue.trim()) {
      wordEditor.showRegenerateConfirm(manualValue);
      return;
    }
    saveManualValue(editingField, manualValue);
  };

  const handleRegenerateSkip = () => {
    if (editingWordIndex !== null) saveManualValue("word", wordEditor.pendingManualWord);
  };

  const handleRegenerateConfirm = async () => {
    if (editingWordIndex === null || !selectedTheme) return;
    if (!canAfford(LLM_SINGLE_WORD_REGEN_CREDITS, "Please sign in to regenerate words.")) return;

    try {
      const result = await wordEditor.regenerateAnswersForWord(selectedTheme.name, selectedWordType);
      if (!result) return;
      finishEdit((previousWord) =>
        applyRegeneratedManualWord({
          previousWord,
          pendingWord: wordEditor.pendingManualWord,
          answer: result.answer,
          wrongAnswers: result.wrongAnswers,
        }),
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Regeneration failed"));
    }
  };

  const promptSummary =
    editingField && selectedTheme && editingWordIndex !== null
      ? buildFieldSummary(
          editingField,
          selectedTheme.name,
          localWords[editingWordIndex]?.word || "",
          selectedWordType,
          editingWrongIndex,
        )
      : "";

  return {
    wordEditor,
    handleEditWord,
    wordEditorProps: {
      editingField: editingField!,
      editingWrongIndex,
      editMode: wordEditor.editMode,
      oldValue: wordEditor.oldValue,
      generatedValue: wordEditor.generatedValue,
      manualValue: wordEditor.manualValue,
      userFeedback: wordEditor.userFeedback,
      promptSummary,
      customInstructions: wordEditor.customInstructions,
      isGenerating: wordEditor.isGenerating,
      isRegenerating: wordEditor.isRegenerating,
      showRegenerateModal: wordEditor.showRegenerateModal,
      pendingManualWord: wordEditor.pendingManualWord,
      onGenerate: () => generateField(wordEditor.generate, "Generation failed"),
      onGoToManual: wordEditor.goToManual,
      onManualValueChange: wordEditor.setManualValue,
      onUserFeedbackChange: wordEditor.setUserFeedback,
      onCustomInstructionsChange: wordEditor.setCustomInstructions,
      onAcceptGenerated: handleAcceptGenerated,
      onRegenerate: () => generateField(wordEditor.regenerate, "Regeneration failed"),
      onSaveManual: handleSaveManual,
      onRegenerateConfirm: handleRegenerateConfirm,
      onRegenerateSkip: handleRegenerateSkip,
      onRegenerateCancel: wordEditor.hideRegenerateConfirm,
    },
  };
}
