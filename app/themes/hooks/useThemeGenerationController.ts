import { type Dispatch, type SetStateAction, useState } from "react";
import type { WordEntry } from "@/lib/types";
import { addWord, generateMoreWords, generateTheme } from "@/lib/themes/api";
import { isWordDuplicate } from "@/lib/themes/themeUiValidation";
import { normalizeThemeName } from "@/lib/themes/serverValidation";
import {
  LLM_ADD_WORD_CREDITS,
  LLM_GENERATE_MORE_WORDS_CREDITS,
  LLM_WORD_THEME_CREDITS,
} from "@/lib/credits/constants";
import {
  DEFAULT_WORD_TYPE,
  GENERATE_MORE_PICK_AND_PRUNE_WORD_COUNT,
  PICK_AND_PRUNE_WORD_COUNT,
  VIEW_MODES,
  type ViewMode,
  type WordType,
} from "../constants";
import type { ThemeDetailTheme } from "../components/ThemeDetail";
import type { PickAndPruneReviewItem } from "../components/PickAndPruneReview";
import { createSaveRequestId } from "../lib/saveRequestId";
import { useGenerationRequest } from "./useGenerationRequest";
import { useLlmCreditGuard } from "./useLlmCreditGuard";
import { type ReviewItem, usePickAndPrune } from "./usePickAndPrune";
import type { WordThemeDraft } from "./useThemeDetailController";

interface UseThemeGenerationControllerParams {
  selectedTheme: ThemeDetailTheme | null;
  selectedWordType: WordType;
  localWords: WordEntry[];
  setLocalWords: Dispatch<SetStateAction<WordEntry[]>>;
  openDraft: (draft: WordThemeDraft) => void;
  setViewMode: Dispatch<SetStateAction<ViewMode>>;
}

/** What the kept words are for: a new theme, or the theme already open. */
type WordReviewDraft =
  | { kind: "new-theme"; details: Omit<WordThemeDraft, "words"> }
  | { kind: "existing-theme" };

const EMPTY_THEME_FORM = { themeName: "", themePrompt: "", wordType: DEFAULT_WORD_TYPE as WordType };

const toReviewItem = ({ index, content }: ReviewItem<WordEntry>): PickAndPruneReviewItem => ({
  index,
  english: content.word,
  spanish: content.answer,
});

/** AI generation for word themes: a new theme, more words, or a single word. */
export function useThemeGenerationController({
  selectedTheme,
  selectedWordType,
  localWords,
  setLocalWords,
  openDraft,
  setViewMode,
}: UseThemeGenerationControllerParams) {
  const canAfford = useLlmCreditGuard();
  const review = usePickAndPrune<WordEntry, WordReviewDraft>();
  const themeRequest = useGenerationRequest();
  const addWordRequest = useGenerationRequest();
  const moreWordsRequest = useGenerationRequest();
  const [themeForm, setThemeForm] = useState(EMPTY_THEME_FORM);
  const [newWordInput, setNewWordInput] = useState("");
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [showAddWordModal, setShowAddWordModal] = useState(false);
  const [showGenerateMoreModal, setShowGenerateMoreModal] = useState(false);

  const canAffordTheme = () =>
    canAfford(LLM_WORD_THEME_CREDITS, "Please sign in to generate themes.");
  const canAffordWord = () => canAfford(LLM_ADD_WORD_CREDITS, "Please sign in to add words.");
  const canAffordMoreWords = () =>
    canAfford(LLM_GENERATE_MORE_WORDS_CREDITS, "Please sign in to generate more words.");

  const resetGenerateModal = (isOpen: boolean) => {
    setShowGenerateModal(isOpen);
    setThemeForm(EMPTY_THEME_FORM);
    themeRequest.reset();
  };

  const handleOpenGenerateModal = () => {
    if (!canAffordTheme()) return;
    review.clear();
    resetGenerateModal(true);
  };

  const handleGenerateTheme = async () => {
    const { themeName, themePrompt, wordType } = themeForm;
    if (!canAffordTheme() || !themeName.trim()) return;

    const words = await themeRequest.run(
      () =>
        generateTheme({
          themeName,
          themePrompt: themePrompt.trim() || undefined,
          wordType,
          wordCount: PICK_AND_PRUNE_WORD_COUNT,
        }),
      "Generation failed",
    );
    if (!words) return;

    review.start(
      {
        kind: "new-theme",
        details: {
          name: normalizeThemeName(themeName),
          description: `Generated theme for: ${themeName}`,
          wordType,
          visibility: "private",
          friendsCanEdit: false,
          saveRequestId: createSaveRequestId(),
        },
      },
      words,
    );
    resetGenerateModal(false);
    setViewMode(VIEW_MODES.PICK_AND_PRUNE_REVIEW);
  };

  const handleContinueReview = () => {
    const keptWords = review.activeItems.map((item) => item.content);
    if (!review.draft || keptWords.length === 0) return;

    if (review.draft.kind === "existing-theme") {
      setLocalWords((words) => [...words, ...keptWords]);
      setViewMode(VIEW_MODES.DETAIL);
    } else {
      openDraft({ ...review.draft.details, words: keptWords });
    }
    review.clear();
  };

  const handleConfirmDiscardReview = () => {
    setViewMode(review.draft?.kind === "existing-theme" ? VIEW_MODES.DETAIL : VIEW_MODES.LIST);
    review.clear();
  };

  const resetAddWordModal = (isOpen: boolean) => {
    setShowAddWordModal(isOpen);
    setNewWordInput("");
    addWordRequest.reset();
  };

  const handleAddWord = async () => {
    const newWord = newWordInput.trim();
    if (!selectedTheme || !newWord) return;

    if (isWordDuplicate(newWord, localWords)) {
      addWordRequest.setError(`"${newWord}" already exists in this theme`);
      return;
    }
    if (!canAffordWord()) return;

    const addedWord = await addWordRequest.run(
      () =>
        addWord({
          themeName: selectedTheme.name,
          wordType: selectedWordType,
          newWord,
          existingWords: localWords.map((word) => word.word),
        }),
      "Failed to add word",
    );
    if (!addedWord) return;
    setLocalWords((words) => [...words, addedWord]);
    resetAddWordModal(false);
  };

  const resetGenerateMoreModal = (isOpen: boolean) => {
    setShowGenerateMoreModal(isOpen);
    moreWordsRequest.reset();
  };

  const handleGenerateMore = async () => {
    if (!selectedTheme || !canAffordMoreWords()) return;

    const words = await moreWordsRequest.run(
      () =>
        generateMoreWords({
          themeName: selectedTheme.name,
          wordType: selectedWordType,
          count: GENERATE_MORE_PICK_AND_PRUNE_WORD_COUNT,
          existingWords: localWords.map((word) => word.word),
        }),
      "Failed to generate words",
    );
    if (!words) return;
    review.start({ kind: "existing-theme" }, words);
    resetGenerateMoreModal(false);
    setViewMode(VIEW_MODES.PICK_AND_PRUNE_REVIEW);
  };

  const reviewKind = review.draft?.kind ?? "new-theme";

  return {
    handleOpenGenerateModal,
    requestDiscardReview: review.requestDiscard,
    openAddWord: () => {
      if (canAffordWord()) resetAddWordModal(true);
    },
    openGenerateMore: () => {
      if (canAffordMoreWords()) resetGenerateMoreModal(true);
    },
    generateModalProps: {
      ...themeForm,
      isOpen: showGenerateModal,
      isGenerating: themeRequest.isRunning,
      error: themeRequest.error,
      onThemeNameChange: (themeName: string) => setThemeForm((form) => ({ ...form, themeName })),
      onThemePromptChange: (themePrompt: string) =>
        setThemeForm((form) => ({ ...form, themePrompt })),
      onWordTypeChange: (wordType: WordType) => setThemeForm((form) => ({ ...form, wordType })),
      onGenerate: handleGenerateTheme,
      onClose: () => resetGenerateModal(false),
    },
    addWordModalProps: {
      isOpen: showAddWordModal,
      newWordInput,
      isAdding: addWordRequest.isRunning,
      error: addWordRequest.error,
      onInputChange: (input: string) => {
        setNewWordInput(input);
        addWordRequest.reset();
      },
      onAdd: handleAddWord,
      onClose: () => resetAddWordModal(false),
    },
    generateMoreModalProps: {
      isOpen: showGenerateMoreModal,
      themeName: selectedTheme?.name ?? "",
      isGenerating: moreWordsRequest.isRunning,
      error: moreWordsRequest.error,
      onGenerate: handleGenerateMore,
      onClose: () => resetGenerateMoreModal(false),
    },
    pickAndPruneReviewProps: {
      reviewKind,
      activeItems: review.activeItems.map(toReviewItem),
      removedItems: review.removedItems.map(toReviewItem),
      removedOpen: review.removedOpen,
      onRemovedOpenChange: review.setRemovedOpen,
      onRemove: review.remove,
      onRestore: review.restore,
      onContinue: handleContinueReview,
      onCancel: review.requestDiscard,
    },
    discardPickAndPruneProps: {
      isOpen: review.showDiscardConfirm,
      reviewKind,
      onConfirm: handleConfirmDiscardReview,
      onCancel: review.cancelDiscard,
    },
  } as const;
}
