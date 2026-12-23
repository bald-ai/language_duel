"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel";
import type { ThemeWithOwner } from "@/convex/themes";
import { isSentenceTheme } from "@/lib/themes/themeContent";
import { hasMissingThemeTts } from "@/lib/themes/tts";
import { VIEW_MODES, type ViewMode } from "../constants";
import { useSentenceThemeController } from "./useSentenceThemeController";
import { useThemeActions } from "./useThemeActions";
import { type DeleteConfirmState, useThemeDetailController } from "./useThemeDetailController";
import { useThemeGenerationController } from "./useThemeGenerationController";
import { useThemeListController } from "./useThemeListController";
import { useThemeWordEditController } from "./useThemeWordEditController";

/** Connects the theme list with the word and sentence editors and picks what the page shows. */
export function useThemesController() {
  const router = useRouter();
  const [viewMode, setViewMode] = useState<ViewMode>(VIEW_MODES.LIST);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState | null>(null);
  const [showContentTypeModal, setShowContentTypeModal] = useState(false);
  const themeActions = useThemeActions();

  const sentence = useSentenceThemeController({
    onAfterSave: () => setViewMode(VIEW_MODES.LIST),
    onAfterCancel: () => setViewMode(VIEW_MODES.LIST),
  });

  const detail = useThemeDetailController({ setDeleteConfirm, themeActions, setViewMode });

  const generation = useThemeGenerationController({
    selectedTheme: detail.selectedTheme,
    selectedWordType: detail.selectedWordType,
    localWords: detail.localWords,
    setLocalWords: detail.setLocalWords,
    openDraft: detail.openDraft,
    setViewMode,
  });

  const wordEdit = useThemeWordEditController({
    selectedTheme: detail.selectedTheme,
    selectedWordType: detail.selectedWordType,
    localWords: detail.localWords,
    setLocalWords: detail.setLocalWords,
    setViewMode,
  });

  const goBack = () => {
    if (sentence.editField) {
      sentence.handleEditFieldCancel();
    } else if (sentence.isReviewActive) {
      sentence.reviewProps.onCancel();
    } else if (sentence.selectedTheme) {
      sentence.handleCancel();
    } else if (viewMode === VIEW_MODES.EDIT_WORD) {
      setViewMode(VIEW_MODES.DETAIL);
      wordEdit.wordEditor.reset();
    } else if (viewMode === VIEW_MODES.PICK_AND_PRUNE_REVIEW) {
      generation.requestDiscardReview();
    } else if (viewMode === VIEW_MODES.DETAIL) {
      detail.closeTheme();
    } else {
      navigateBackFromThemeList(router);
    }
  };

  // The list's handlers keep their identity, so its memoized cards only redraw
  // when their own theme changes.
  const { openTheme: openWordTheme } = detail;
  const { openSavedTheme: openSentenceTheme } = sentence;
  const openTheme = useCallback(
    (theme: ThemeWithOwner) => {
      if (isSentenceTheme(theme)) {
        openSentenceTheme(theme);
        setViewMode(VIEW_MODES.DETAIL);
      } else {
        openWordTheme(theme);
      }
    },
    [openSentenceTheme, openWordTheme],
  );

  const { duplicate } = themeActions;
  const duplicateTheme = useCallback(
    async (themeId: Id<"themes">) => {
      const result = await duplicate(themeId);
      if (!result.ok) toast.error(result.error);
    },
    [duplicate],
  );

  const list = useThemeListController({
    deletingThemeId: themeActions.deletingThemeId,
    duplicatingThemeId: themeActions.duplicatingThemeId,
    onOpenTheme: openTheme,
    onDeleteTheme: detail.handleDeleteTheme,
    onDuplicateTheme: duplicateTheme,
    onGenerateNew: () => setShowContentTypeModal(true),
    onBack: goBack,
  });

  const confirmDeleteTheme = async () => {
    if (!deleteConfirm?.themeId) return;
    const result = await themeActions.remove(deleteConfirm.themeId);
    if (!result.ok) toast.error(result.error);
    setDeleteConfirm(null);
  };

  return {
    // View state + the two render gates page.tsx switches on.
    viewMode,
    selectedTheme: detail.selectedTheme,
    wordEditorState: wordEdit.wordEditor,

    listProps: list.listProps,
    friendFilterModalProps: list.friendFilterModalProps,
    contentTypeModalProps: {
      isOpen: showContentTypeModal,
      onPickWord: () => {
        setShowContentTypeModal(false);
        generation.handleOpenGenerateModal();
      },
      // The list stays visible until the generation returns something to
      // review, so cancelling does not leave a blank page.
      onPickSentence: () => {
        setShowContentTypeModal(false);
        sentence.openGenerateModal();
      },
      onClose: () => setShowContentTypeModal(false),
    },
    deleteConfirmProps: {
      isOpen: deleteConfirm !== null,
      itemName: deleteConfirm?.themeName || deleteConfirm?.wordName || "",
      itemType: deleteConfirm?.type ?? "word",
      isDeleting: themeActions.deletingThemeId !== null,
      onConfirm:
        deleteConfirm?.type === "theme"
          ? confirmDeleteTheme
          : () => detail.confirmDeleteWord(deleteConfirm),
      onCancel: () => setDeleteConfirm(null),
    },

    // Word themes
    generateModalProps: generation.generateModalProps,
    pickAndPruneReviewProps: generation.pickAndPruneReviewProps,
    discardPickAndPruneProps: generation.discardPickAndPruneProps,
    addWordModalProps: generation.addWordModalProps,
    generateMoreModalProps: generation.generateMoreModalProps,
    wordEditorProps: { ...wordEdit.wordEditorProps, onBack: goBack },
    detailProps: {
      theme: detail.selectedTheme!,
      localWords: detail.localWords,
      onThemeNameChange: detail.handleThemeNameChange,
      onDeleteWord: detail.handleDeleteWord,
      onEditWord: wordEdit.handleEditWord,
      onSave: detail.handleSaveTheme,
      onCancel: detail.closeTheme,
      isSaving: themeActions.isSaving,
      onOpenAddWord: generation.openAddWord,
      onOpenGenerateMore: generation.openGenerateMore,
      isUpdatingVisibility: detail.isUpdatingVisibility,
      onVisibilityChange: detail.handleVisibilityChange,
      isUpdatingFriendsCanEdit: detail.isUpdatingFriendsCanEdit,
      onFriendsCanEditChange: detail.handleFriendsCanEditChange,
      isGeneratingTTS: detail.audio.isGeneratingTTS,
      isTTSUpToDate: !hasMissingThemeTts(detail.localWords),
      onGenerateTTS: detail.audio.generateTTS,
      playingIndex: detail.audio.playingIndex,
      onPlayWordTTS: detail.audio.playItem,
    },

    // Sentence themes
    isSentenceFlowActive: sentence.selectedTheme !== null,
    isSentenceReviewActive: sentence.isReviewActive,
    sentenceEditField: sentence.editField,
    sentenceDetailProps: sentence.selectedTheme && {
      theme: sentence.selectedTheme,
      localRounds: sentence.localRounds,
      onThemeNameChange: sentence.handleThemeNameChange,
      onDeleteRound: sentence.handleDeleteRound,
      onEditField: sentence.handleEditField,
      onToggleFreeWord: sentence.handleToggleFreeWord,
      onSave: sentence.handleSave,
      onCancel: sentence.handleCancel,
      isSaving: sentence.isSaving,
      onOpenAddRound: sentence.openAddSentence,
      onOpenGenerateMore: sentence.openGenerateMoreModal,
      isUpdatingVisibility: sentence.isUpdatingVisibility,
      onVisibilityChange: sentence.handleVisibilityChange,
      isUpdatingFriendsCanEdit: sentence.isUpdatingFriendsCanEdit,
      onFriendsCanEditChange: sentence.handleFriendsCanEditChange,
      isGeneratingTTS: sentence.audio.isGeneratingTTS,
      isTTSUpToDate: sentence.isTTSUpToDate,
      onGenerateTTS: sentence.isDraft ? undefined : sentence.audio.generateTTS,
      playingIndex: sentence.audio.playingIndex,
      onPlaySentenceTTS: sentence.audio.playItem,
    },
    sentenceEditorProps: sentence.editField && {
      ...sentence.editField,
      themeName: sentence.selectedTheme?.name ?? "",
      onSave: sentence.handleEditFieldSave,
      onBack: sentence.handleEditFieldCancel,
    },
    sentenceGenerateModalProps: {
      isOpen: sentence.isGenerateModalOpen,
      isGenerating: sentence.isGenerating,
      error: sentence.generationError,
      onClose: sentence.closeGenerateModal,
      onGenerate: sentence.generateAndReview,
    },
    sentenceGenerateMoreModalProps: {
      isOpen: sentence.isGenerateMoreModalOpen,
      themeName: sentence.selectedTheme?.name ?? "",
      isGenerating: sentence.isGenerating,
      error: sentence.generationError,
      onClose: sentence.closeGenerateMoreModal,
      onGenerate: sentence.generateMoreAndReview,
    },
    addSentenceModalProps: sentence.addSentenceModalProps,
    sentencePickAndPruneReviewProps: sentence.reviewProps,
    sentenceReviewDiscardProps: {
      isOpen: sentence.reviewDiscardConfirm,
      reviewKind: sentence.reviewKind,
      onConfirm: sentence.confirmDiscardReview,
      onCancel: sentence.cancelDiscardReview,
    },
    sentenceDiscardConfirmProps: {
      isOpen: sentence.showDiscardConfirm,
      reviewKind: sentence.isDraft ? ("new-theme" as const) : ("existing-theme" as const),
      onConfirm: sentence.confirmDiscard,
      onCancel: sentence.cancelDiscard,
    },
  };
}

function navigateBackFromThemeList(router: ReturnType<typeof useRouter>) {
  if (typeof window !== "undefined" && window.history.length > 1) {
    router.back();
  } else {
    router.push("/");
  }
}
