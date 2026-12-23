"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import type { Id } from "@/convex/_generated/dataModel";
import {
  LLM_ADD_LANGUAGE_SENTENCES_CREDITS,
  LLM_ADD_LANGUAGE_WORDS_CREDITS,
} from "@/lib/credits/constants";
import { hasMissingThemeTts } from "@/lib/themes/tts";
import { isSentenceTheme } from "@/lib/themes/themeContent";
import { VIEW_MODES, type ViewMode } from "../constants";
import { useThemeActions } from "./useThemeActions";
import { useThemeDetailController } from "./useThemeDetailController";
import { useThemeGenerationController } from "./useThemeGenerationController";
import { useThemeListController } from "./useThemeListController";
import { useThemeTtsController } from "./useThemeTtsController";
import { useThemeWordEditController } from "./useThemeWordEditController";
import {
  useSentenceThemeController,
  type SentenceThemeGenerationInput,
} from "./useSentenceThemeController";
import type { ThemeLanguageBarProps } from "../components/ThemeLanguageBar";
import type { DeleteConfirmState } from "./themeControllerTypes";
import type { ThemeWithOwner } from "@/convex/themes";
import { toast } from "sonner";

export function useThemesController() {
  const router = useRouter();
  const [viewMode, setViewMode] = useState<ViewMode>(VIEW_MODES.LIST);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState | null>(
    null,
  );
  const [showContentTypeModal, setShowContentTypeModal] = useState(false);
  const themeActions = useThemeActions();

  const sentenceController = useSentenceThemeController({
    onAfterSave: () => setViewMode(VIEW_MODES.LIST),
    onAfterCancel: () => setViewMode(VIEW_MODES.LIST),
  });

  const detail = useThemeDetailController({
    setDeleteConfirm,
    themeActions,
    setViewMode,
  });

  const generation = useThemeGenerationController({
    selectedTheme: detail.selectedTheme,
    selectedWordType: detail.selectedWordType,
    selectedThemeState: detail.selectedThemeState,
    language: detail.language,
    localWords: detail.localWords,
    setLocalWords: detail.setLocalWords,
    setSelectedThemeState: detail.setSelectedThemeState,
    setViewMode,
  });

  const wordEdit = useThemeWordEditController({
    selectedTheme: detail.selectedTheme,
    selectedWordType: detail.selectedWordType,
    language: detail.language,
    localWords: detail.localWords,
    setLocalWords: detail.setLocalWords,
    setViewMode,
  });

  const goBack = useCallback(() => {
    if (sentenceController.editField) {
      sentenceController.handleEditFieldCancel();
      return;
    }
    if (sentenceController.isReviewActive) {
      // Mirror the word pick-and-prune back behaviour: confirm before dropping
      // the freshly generated rounds.
      sentenceController.reviewProps.onCancel();
      return;
    }
    if (sentenceController.selectedState !== null) {
      // Mirror the word-theme back behaviour: go through the discard confirm so
      // a draft (~20 rounds) or saved-theme edit isn't wiped on a stray tap.
      sentenceController.handleCancel();
      return;
    }
    if (viewMode === VIEW_MODES.EDIT_WORD) {
      setViewMode(VIEW_MODES.DETAIL);
      wordEdit.wordEditor.reset();
    } else if (viewMode === VIEW_MODES.PICK_AND_PRUNE_REVIEW) {
      generation.requestDiscardPickAndPrune();
    } else if (viewMode === VIEW_MODES.DETAIL) {
      setViewMode(VIEW_MODES.LIST);
      detail.resetSelection();
    } else {
      navigateBackFromThemeList(router);
    }
  }, [
    detail,
    generation,
    router,
    sentenceController,
    viewMode,
    wordEdit.wordEditor,
  ]);

  // Route theme opens by content type: sentence themes go to the sentence
  // detail flow, word themes stay on the existing detail controller.
  const handleOpenTheme = useCallback(
    (theme: ThemeWithOwner) => {
      if (isSentenceTheme(theme)) {
        sentenceController.openSavedTheme(theme);
        setViewMode(VIEW_MODES.DETAIL);
        return;
      }
      detail.openTheme(theme);
    },
    [detail, sentenceController],
  );

  const handleGenerateNew = useCallback(() => {
    setShowContentTypeModal(true);
  }, []);

  const handlePickWordContentType = useCallback(() => {
    setShowContentTypeModal(false);
    generation.handleOpenGenerateModal();
  }, [generation]);

  const handlePickSentenceContentType = useCallback(() => {
    setShowContentTypeModal(false);
    // Stay on the list until the generation actually returns a draft (the
    // sentence controller flips view mode via the unsaved draft callback).
    // Switching to DETAIL up front leaves a blank page when the user cancels.
    sentenceController.openGenerateModal();
  }, [sentenceController]);

  const list = useThemeListController({
    deletingThemeId: themeActions.deletingThemeId,
    duplicatingThemeId: themeActions.duplicatingThemeId,
    onOpenTheme: handleOpenTheme,
    onDeleteTheme: detail.handleDeleteTheme,
    onDuplicateTheme: async (themeId: Id<"themes">) => {
      const result = await themeActions.duplicate(themeId);
      if (!result.ok) {
        toast.error(result.error || "Failed to duplicate theme");
      }
    },
    onGenerateNew: handleGenerateNew,
    onBack: goBack,
  });

  const tts = useThemeTtsController({
    selectedTheme: detail.selectedTheme,
    selectedThemeState: detail.selectedThemeState,
    setSelectedThemeState: detail.setSelectedThemeState,
    language: detail.language,
    setLocalWords: detail.setLocalWords,
    hasUnsavedThemeChanges: detail.hasUnsavedThemeChanges,
  });

  const confirmDeleteTheme = useCallback(async () => {
    if (!deleteConfirm?.themeId) return;
    const result = await themeActions.remove(deleteConfirm.themeId);
    if (!result.ok) {
      toast.error(result.error || "Failed to delete theme");
    }
    setDeleteConfirm(null);
  }, [deleteConfirm, themeActions]);

  const detailProps = buildWordThemeDetailProps(
    detail,
    generation,
    wordEdit,
    themeActions,
    tts,
  );

  // Sentence-theme prop bundles consumed by page.tsx
  const sentenceDetailProps = buildSentenceThemeDetailProps(sentenceController);

  const sentenceEditorProps = buildSentenceEditorProps(sentenceController);

  const sentenceGenerateModalProps = {
    isOpen: sentenceController.isGenerateModalOpen,
    isGenerating: sentenceController.isGenerating,
    error: sentenceController.generationError,
    onClose: sentenceController.closeGenerateModal,
    learningLanguage: sentenceController.learningLanguage,
    onGenerate: (input: SentenceThemeGenerationInput) =>
      sentenceController.generateAndReview(input),
  };

  const sentencePickAndPruneReviewProps = sentenceController.reviewProps;

  const sentenceReviewDiscardProps = {
    isOpen: sentenceController.reviewDiscardConfirm,
    reviewKind: sentenceController.reviewKind,
    onConfirm: sentenceController.confirmDiscardReview,
    onCancel: sentenceController.cancelDiscardReview,
  };

  const sentenceGenerateMoreModalProps = {
    isOpen: sentenceController.isGenerateMoreModalOpen,
    themeName: sentenceController.selectedTheme?.name ?? "",
    isGenerating: sentenceController.isGenerating,
    error: sentenceController.generationError,
    onClose: sentenceController.closeGenerateMoreModal,
    onGenerate: () => sentenceController.generateMoreAndReview(),
  };

  const addSentenceModalProps = sentenceController.addSentenceModalProps;

  const contentTypeModalProps = {
    isOpen: showContentTypeModal,
    onPickWord: handlePickWordContentType,
    onPickSentence: handlePickSentenceContentType,
    onClose: () => setShowContentTypeModal(false),
  };

  const sentenceDiscardConfirmProps = {
    isOpen: sentenceController.showDiscardConfirm,
    reviewKind: sentenceController.discardReviewKind,
    onConfirm: sentenceController.confirmDiscard,
    onCancel: sentenceController.cancelDiscard,
  };

  return {
    // View state + the two render gates page.tsx switches on.
    viewMode,
    selectedTheme: detail.selectedTheme,
    wordEditorState: wordEdit.wordEditor,
    // Word-theme prop bundles
    listProps: list.listProps,
    friendFilterModalProps: list.friendFilterModalProps,
    generateModalProps: generation.generateModalProps,
    pickAndPruneReviewProps: generation.pickAndPruneReviewProps,
    detailProps,
    addWordModalProps: generation.addWordModalProps,
    generateMoreModalProps: generation.generateMoreModalProps,
    wordEditorProps: {
      ...wordEdit.wordEditorProps,
      onBack: goBack,
    },
    deleteConfirmProps: buildDeleteConfirmProps(
      deleteConfirm,
      detail,
      confirmDeleteTheme,
      () => setDeleteConfirm(null),
    ),
    discardPickAndPruneProps: generation.discardPickAndPruneProps,
    renameLanguagesProps: {
      languages: detail.renamedLanguages,
      itemLabel: "words" as const,
      onSave: detail.saveWithRename,
      onCancel: detail.cancelRename,
    },
    // Sentence-theme prop bundles
    isSentenceFlowActive: sentenceController.selectedTheme !== null,
    isSentenceReviewActive: sentenceController.isReviewActive,
    sentenceEditField: sentenceController.editField,
    sentenceDetailProps,
    sentenceEditorProps,
    sentenceGenerateModalProps,
    sentenceGenerateMoreModalProps,
    addSentenceModalProps,
    sentencePickAndPruneReviewProps,
    sentenceReviewDiscardProps,
    sentenceDiscardConfirmProps,
    sentenceRenameLanguagesProps: {
      languages: sentenceController.renamedLanguages,
      itemLabel: "sentences" as const,
      onSave: sentenceController.saveWithRename,
      onCancel: sentenceController.cancelRename,
    },
    sentenceDeleteConfirmProps: {
      isOpen: sentenceController.roundDelete !== null,
      itemName: sentenceController.roundDelete?.englishPrompt ?? "",
      itemType: "sentence" as const,
      otherLanguages: sentenceController.roundDelete?.otherLanguages,
      onConfirm: sentenceController.confirmDeleteRound,
      onCancel: sentenceController.cancelDeleteRound,
    },
    contentTypeModalProps,
  };
}

function buildWordThemeDetailProps(
  detail: ReturnType<typeof useThemeDetailController>,
  generation: ReturnType<typeof useThemeGenerationController>,
  wordEdit: ReturnType<typeof useThemeWordEditController>,
  themeActions: ReturnType<typeof useThemeActions>,
  tts: ReturnType<typeof useThemeTtsController>,
) {
  return {
    theme: detail.selectedTheme!,
    localWords: detail.localWords,
    languageBar: {
      language: detail.language,
      progress: detail.languageProgress,
      hasUnsavedChanges: detail.hasUnsavedThemeChanges,
      canEdit: detail.selectedTheme?.canEdit ?? false,
      itemLabel: "words",
      onSelectLanguage: detail.handleSelectLanguage,
      missingCount: generation.missingLanguageCount,
      isAddingLanguage: generation.addLanguage.isAdding,
      addLanguageError: generation.addLanguage.error,
      creditsPerBatch: LLM_ADD_LANGUAGE_WORDS_CREDITS,
      onAddNextBatch: () => void generation.addLanguage.addNextBatch(),
    } satisfies ThemeLanguageBarProps,
    onThemeNameChange: detail.handleThemeNameChange,
    onDeleteWord: detail.handleDeleteWord,
    onEditWord: wordEdit.handleEditWord,
    onSave: detail.handleSaveTheme,
    onCancel: detail.handleCancelTheme,
    isSaving: themeActions.isCreating || themeActions.isUpdating,
    onOpenAddWord: generation.openAddWord,
    onOpenGenerateMore: generation.openGenerateMore,
    visibility: detail.selectedTheme === null ? "private" : detail.selectedTheme.visibility,
    isUpdatingVisibility: detail.isUpdatingVisibility,
    onVisibilityChange: detail.handleVisibilityChange,
    friendsCanEdit: detail.selectedTheme?.friendsCanEdit || false,
    isUpdatingFriendsCanEdit: detail.isUpdatingFriendsCanEdit,
    onFriendsCanEditChange: detail.handleFriendsCanEditChange,
    isGeneratingTTS: tts.isGeneratingTTS,
    isTTSUpToDate: !hasMissingThemeTts(detail.localWords),
    onGenerateTTS: tts.handleGenerateThemeTTS,
    playingWordKey: tts.playingWordKey,
    onPlayWordTTS: tts.handlePlayThemeWordTTS,
  };
}

function buildSentenceThemeDetailProps(
  sentenceController: ReturnType<typeof useSentenceThemeController>,
) {
  return sentenceController.selectedTheme
    ? {
        theme: sentenceController.selectedTheme,
        localRounds: sentenceController.localRounds,
        languageBar: {
          language: sentenceController.language,
          progress: sentenceController.languageProgress,
          hasUnsavedChanges: sentenceController.hasUnsavedSentenceChanges,
          canEdit: sentenceController.selectedTheme.canEdit,
          itemLabel: "sentences",
          onSelectLanguage: sentenceController.handleSelectLanguage,
          missingCount: sentenceController.missingLanguageCount,
          isAddingLanguage: sentenceController.addLanguage.isAdding,
          addLanguageError: sentenceController.addLanguage.error,
          creditsPerBatch: LLM_ADD_LANGUAGE_SENTENCES_CREDITS,
          onAddNextBatch: () => void sentenceController.addLanguage.addNextBatch(),
        } satisfies ThemeLanguageBarProps,
        onThemeNameChange: sentenceController.handleThemeNameChange,
        onDeleteRound: sentenceController.handleDeleteRound,
        onEditField: sentenceController.handleEditField,
        onToggleFreeWord: sentenceController.handleToggleFreeWord,
        onSave: sentenceController.handleSave,
        onCancel: sentenceController.handleCancel,
        isSaving: sentenceController.isSaving,
        onOpenAddRound: sentenceController.handleAddManualRound,
        onOpenGenerateMore: sentenceController.openGenerateMoreModal,
        visibility: sentenceController.selectedTheme.visibility,
        onVisibilityChange: sentenceController.handleVisibilityChange,
        friendsCanEdit:
          sentenceController.selectedTheme.friendsCanEdit ?? false,
        onFriendsCanEditChange: sentenceController.handleFriendsCanEditChange,
        isGeneratingTTS: sentenceController.isGeneratingTTS,
        isTTSUpToDate: sentenceController.isTTSUpToDate,
        onGenerateTTS:
          sentenceController.selectedState?.kind === "saved"
            ? sentenceController.handleGenerateSentenceTTS
            : undefined,
        playingRoundKey: sentenceController.playingRoundKey,
        onPlaySentenceTTS: sentenceController.handlePlaySentenceTTS,
      }
    : null;
}

function buildSentenceEditorProps(
  sentenceController: ReturnType<typeof useSentenceThemeController>,
) {
  return sentenceController.editField
    ? {
        themeName: sentenceController.selectedTheme?.name ?? "",
        language: sentenceController.language,
        roundIndex: sentenceController.editField.roundIndex,
        field: sentenceController.editField.field,
        distractorIndex: sentenceController.editField.distractorIndex,
        initialValue: sentenceController.editField.initialValue,
        onSave: sentenceController.handleEditFieldSave,
        onBack: sentenceController.handleEditFieldCancel,
      }
    : null;
}

function navigateBackFromThemeList(router: ReturnType<typeof useRouter>) {
  if (typeof window !== "undefined" && window.history.length > 1) {
    router.back();
  } else {
    router.push("/");
  }
}

function buildDeleteConfirmProps(
  deleteConfirm: DeleteConfirmState | null,
  detail: ReturnType<typeof useThemeDetailController>,
  confirmDeleteTheme: () => Promise<void>,
  onCancel: () => void,
) {
  const selection: DeleteConfirmState = deleteConfirm ?? { type: "word" };
  return {
    isOpen: deleteConfirm !== null,
    itemName: selection.themeName || selection.wordName || "",
    itemType: selection.type,
    otherLanguages: selection.otherLanguages,
    onConfirm:
      selection.type === "theme"
        ? confirmDeleteTheme
        : () => detail.confirmDeleteWord(deleteConfirm),
    onCancel: onCancel,
  };
}
