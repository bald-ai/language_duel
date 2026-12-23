"use client";

import { useCallback, useState } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { ThemeWithOwner } from "@/convex/themes";
import type { SentenceRoundInput } from "@/lib/themes/sentenceTypes";
import { getErrorMessage } from "@/lib/errors";
import { normalizeForComparison } from "@/lib/stringUtils";
import {
  addSentenceRound,
  generateMoreSentenceRounds,
  generateSentenceTheme,
} from "@/lib/themes/api";
import {
  SENTENCE_GENERATE_MORE_PICK_AND_PRUNE_ROUND_COUNT,
  SENTENCE_MAX_GENERATION_ROUND_COUNT,
  SENTENCE_MIN_GENERATION_ROUND_COUNT,
} from "@/lib/themes/sentenceConstants";
import { areSentenceRoundsEqual } from "@/lib/themes/sentenceEditing";
import { toggleSentenceFreeWordPosition } from "@/lib/themes/sentenceValidation";
import { normalizeThemeName } from "@/lib/themes/serverValidation";
import { isSentenceTheme } from "@/lib/themes/themeContent";
import { getSentenceThemeSaveErrorMessage } from "@/lib/themes/themeUiValidation";
import { hasMissingThemeTts } from "@/lib/themes/tts";
import {
  LLM_ADD_SENTENCE_CREDITS,
  LLM_GENERATE_MORE_SENTENCES_CREDITS,
  LLM_SENTENCE_THEME_CREDITS,
} from "@/lib/credits/constants";
import type { PickAndPruneReviewItem } from "../components/PickAndPruneReview";
import type { SentenceRoundField } from "../components/SentenceRoundCard";
import type { EditableTheme } from "../components/ThemeDetailFrame";
import { createSaveRequestId } from "../lib/saveRequestId";
import { updateSentenceRoundField } from "../lib/sentenceRoundEditing";
import { useGenerationRequest } from "./useGenerationRequest";
import { useLlmCreditGuard } from "./useLlmCreditGuard";
import { type ReviewItem, usePickAndPrune } from "./usePickAndPrune";
import { useThemeAudio } from "./useThemeAudio";
import {
  type SavedTheme,
  type ThemeDraftDetails,
  type ThemeSelection,
  useThemeSelection,
} from "./useThemeSelection";

interface SentenceThemeDraft extends ThemeDraftDetails {
  rounds: SentenceRoundInput[];
}

export interface SentenceEditField {
  roundIndex: number;
  field: SentenceRoundField;
  distractorIndex?: number;
  initialValue: string;
}

/** What the kept rounds are for: a new theme, or the theme already open. */
type SentenceReviewDraft =
  | { kind: "new-theme"; details: ThemeDraftDetails }
  | { kind: "existing-theme" };

function toDetailTheme(
  selection: ThemeSelection<SavedTheme<"sentence">, SentenceThemeDraft>,
): EditableTheme | null {
  if (!selection) return null;
  return selection.kind === "saved"
    ? selection.theme
    : { ...selection.draft, isOwner: true, canEdit: true };
}

const toReviewItem = ({
  index,
  content,
}: ReviewItem<SentenceRoundInput>): PickAndPruneReviewItem => ({
  index,
  english: content.englishPrompt,
  spanish: content.spanishSentence,
});

function getFilledValues(
  rounds: SentenceRoundInput[],
  field: "englishPrompt" | "spanishSentence",
): string[] {
  return rounds.map((round) => round[field].trim()).filter((value) => value !== "");
}

function findDuplicateEnglishPrompt(
  englishPrompt: string,
  rounds: SentenceRoundInput[],
): string | undefined {
  const key = normalizeForComparison(englishPrompt);
  if (key === "") return undefined;
  return rounds.find((round) => normalizeForComparison(round.englishPrompt) === key)?.englishPrompt;
}

function getFieldValue(
  round: SentenceRoundInput,
  field: SentenceRoundField,
  distractorIndex = 0,
): string {
  if (field === "english") return round.englishPrompt;
  if (field === "spanish") return round.spanishSentence;
  return round.distractors[distractorIndex] ?? "";
}

/** The open sentence theme, its unsaved edits, and AI generation for it. */
export function useSentenceThemeController({
  onAfterSave,
  onAfterCancel,
}: {
  onAfterSave: () => void;
  onAfterCancel: () => void;
}) {
  const canAfford = useLlmCreditGuard();
  const themeSelection = useThemeSelection<SavedTheme<"sentence">, SentenceThemeDraft>();
  const { selection, select, isRenamed } = themeSelection;
  const review = usePickAndPrune<SentenceRoundInput, SentenceReviewDraft>();
  const generation = useGenerationRequest();
  const addition = useGenerationRequest();
  const createTheme = useMutation(api.themes.createTheme);
  const updateTheme = useMutation(api.themes.updateTheme);

  const [localRounds, setLocalRounds] = useState<SentenceRoundInput[]>([]);
  const [editField, setEditField] = useState<SentenceEditField | null>(null);
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [isGenerateMoreModalOpen, setIsGenerateMoreModalOpen] = useState(false);
  const [isAddSentenceModalOpen, setIsAddSentenceModalOpen] = useState(false);
  const [addSentencePrompt, setAddSentencePrompt] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const selectedTheme = toDetailTheme(selection);
  const hasUnsavedChanges =
    selection?.kind === "unsaved" ||
    (selection?.kind === "saved" &&
      (isRenamed || !areSentenceRoundsEqual(localRounds, selection.theme.sentenceRounds)));

  const audio = useThemeAudio({
    themeId: themeSelection.savedThemeId,
    canGenerate: selectedTheme?.canEdit ?? false,
    hasUnsavedChanges,
    itemLabel: "sentences",
    onRefreshed: (theme) => {
      if (theme.contentType !== "sentence") return;
      themeSelection.applyRefreshedTheme(theme);
      setLocalRounds(theme.sentenceRounds);
    },
  });

  const canAffordTheme = () =>
    canAfford(LLM_SENTENCE_THEME_CREDITS, "Please sign in to generate themes.");
  const canAffordMoreSentences = () =>
    canAfford(LLM_GENERATE_MORE_SENTENCES_CREDITS, "Please sign in.");
  const canAffordSentence = () =>
    canAfford(LLM_ADD_SENTENCE_CREDITS, "Please sign in to add sentences.");

  const openSavedTheme = useCallback(
    (theme: ThemeWithOwner) => {
      if (!isSentenceTheme(theme)) return;
      select({ kind: "saved", theme });
      setLocalRounds(theme.sentenceRounds);
      setEditField(null);
    },
    [select],
  );

  const closeTheme = () => {
    select(null);
    setLocalRounds([]);
    setEditField(null);
  };

  const openGenerateModal = () => {
    if (!canAffordTheme()) return;
    generation.reset();
    setIsGenerateModalOpen(true);
  };

  const closeGenerateModal = () => {
    if (generation.isRunning) return;
    generation.reset();
    setIsGenerateModalOpen(false);
  };

  const generateAndReview = async (input: {
    themeName: string;
    themePrompt: string;
    targetRoundCount: number;
  }) => {
    const themeName = input.themeName.trim();
    if (!themeName || !canAffordTheme()) return;

    const targetRoundCount = Math.min(
      SENTENCE_MAX_GENERATION_ROUND_COUNT,
      Math.max(SENTENCE_MIN_GENERATION_ROUND_COUNT, input.targetRoundCount),
    );
    const rounds = await generation.run(
      () =>
        generateSentenceTheme({
          themeName,
          themePrompt: input.themePrompt.trim() || undefined,
          // Twice the target, so there is something to prune in the review.
          roundCount: targetRoundCount * 2,
        }),
      "Generation failed",
    );
    if (!rounds) return;

    setIsGenerateModalOpen(false);
    review.start(
      {
        kind: "new-theme",
        details: {
          name: normalizeThemeName(themeName),
          description: `Generated sentence theme for: ${themeName}`,
          visibility: "private",
          friendsCanEdit: false,
          saveRequestId: createSaveRequestId(),
        },
      },
      rounds,
    );
  };

  const openGenerateMoreModal = () => {
    if (!selectedTheme || !canAffordMoreSentences()) return;
    generation.reset();
    setIsGenerateMoreModalOpen(true);
  };

  const closeGenerateMoreModal = () => {
    if (generation.isRunning) return;
    generation.reset();
    setIsGenerateMoreModalOpen(false);
  };

  const generateMoreAndReview = async () => {
    if (!selectedTheme || !canAffordMoreSentences()) return;
    const rounds = await generation.run(
      () =>
        generateMoreSentenceRounds({
          themeName: selectedTheme.name,
          roundCount: SENTENCE_GENERATE_MORE_PICK_AND_PRUNE_ROUND_COUNT,
          existingSpanishSentences: getFilledValues(localRounds, "spanishSentence"),
        }),
      "Failed to generate more rounds",
    );
    if (!rounds) return;
    review.start({ kind: "existing-theme" }, rounds);
    setIsGenerateMoreModalOpen(false);
  };

  const handleContinueReview = () => {
    const keptRounds = review.activeItems.map((item) => item.content);
    if (!review.draft || keptRounds.length === 0) return;

    if (review.draft.kind === "existing-theme") {
      setLocalRounds((rounds) => [...rounds, ...keptRounds]);
    } else {
      select({ kind: "unsaved", draft: { ...review.draft.details, rounds: keptRounds } });
      setLocalRounds(keptRounds);
    }
    review.clear();
  };

  const confirmDiscardReview = () => {
    const isNewTheme = review.draft?.kind === "new-theme";
    review.clear();
    if (isNewTheme) onAfterCancel();
  };

  const setAddSentenceModal = (isOpen: boolean) => {
    setIsAddSentenceModalOpen(isOpen);
    setAddSentencePrompt("");
    addition.reset();
  };

  const handleAddSentence = async () => {
    const englishPrompt = addSentencePrompt.trim();
    if (!selectedTheme || !englishPrompt) return;

    const duplicatePrompt = findDuplicateEnglishPrompt(englishPrompt, localRounds);
    if (duplicatePrompt) {
      addition.setError(
        `"${englishPrompt}" already exists in this theme as "${duplicatePrompt}"`,
      );
      return;
    }
    if (!canAffordSentence()) return;

    const round = await addition.run(
      () =>
        addSentenceRound({
          themeName: selectedTheme.name,
          englishPrompt,
          existingEnglishPrompts: getFilledValues(localRounds, "englishPrompt"),
          existingSpanishSentences: getFilledValues(localRounds, "spanishSentence"),
        }),
      "Failed to generate sentence",
    );
    if (!round) return;
    setLocalRounds((rounds) => [...rounds, round]);
    setAddSentenceModal(false);
  };

  const updateRound = (
    roundIndex: number,
    update: (round: SentenceRoundInput) => SentenceRoundInput,
  ) =>
    setLocalRounds((rounds) =>
      rounds.map((round, index) => (index === roundIndex ? update(round) : round)),
    );

  const handleEditField = (
    roundIndex: number,
    field: SentenceRoundField,
    distractorIndex?: number,
  ) => {
    const round = localRounds[roundIndex];
    if (!round) return;
    setEditField({
      roundIndex,
      field,
      distractorIndex,
      initialValue: getFieldValue(round, field, distractorIndex),
    });
  };

  const handleEditFieldSave = (nextValue: string) => {
    if (!editField) return;
    updateRound(editField.roundIndex, (round) =>
      updateSentenceRoundField(round, editField, nextValue),
    );
    setEditField(null);
  };

  const handleToggleFreeWord = (roundIndex: number, tokenIndex: number) =>
    updateRound(roundIndex, (round) => ({
      ...round,
      freeWordPositions: toggleSentenceFreeWordPosition(
        round.spanishSentence,
        round.freeWordPositions,
        tokenIndex,
      ),
    }));

  const handleSave = async () => {
    if (!selection) return;
    const saveError = getSentenceThemeSaveErrorMessage(localRounds);
    if (saveError) {
      toast.error(saveError);
      return;
    }
    setIsSaving(true);
    try {
      if (selection.kind === "unsaved") {
        const { rounds: _generatedRounds, ...details } = selection.draft;
        await createTheme({ ...details, contentType: "sentence", sentenceRounds: localRounds });
        toast.success("Sentence theme created");
      } else {
        await updateTheme({
          themeId: selection.theme._id,
          name: selection.theme.name,
          sentenceRounds: localRounds,
        });
      }
      closeTheme();
      onAfterSave();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to save sentence theme"));
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDiscard = () => {
    setShowDiscardConfirm(false);
    closeTheme();
    onAfterCancel();
  };

  /** Asks first when leaving would lose a generated draft or unsaved edits. */
  const handleCancel = () => {
    if (!selection) return;
    if (hasUnsavedChanges) setShowDiscardConfirm(true);
    else confirmDiscard();
  };

  return {
    selectedTheme,
    isDraft: selection?.kind === "unsaved",
    localRounds,
    editField,
    isSaving,
    isTTSUpToDate: !hasMissingThemeTts(localRounds),
    audio,
    isUpdatingVisibility: themeSelection.isUpdatingVisibility,
    isUpdatingFriendsCanEdit: themeSelection.isUpdatingFriendsCanEdit,
    showDiscardConfirm,

    isGenerating: generation.isRunning,
    generationError: generation.error,
    isGenerateModalOpen,
    isGenerateMoreModalOpen,
    openGenerateModal,
    closeGenerateModal,
    generateAndReview,
    openGenerateMoreModal,
    closeGenerateMoreModal,
    generateMoreAndReview,

    isReviewActive: review.draft !== null,
    reviewKind: review.draft?.kind ?? "new-theme",
    reviewProps: {
      reviewKind: review.draft?.kind ?? "new-theme",
      activeItems: review.activeItems.map(toReviewItem),
      removedItems: review.removedItems.map(toReviewItem),
      removedOpen: review.removedOpen,
      onRemovedOpenChange: review.setRemovedOpen,
      onRemove: review.remove,
      onRestore: review.restore,
      onContinue: handleContinueReview,
      onCancel: review.requestDiscard,
    },
    reviewDiscardConfirm: review.showDiscardConfirm,
    confirmDiscardReview,
    cancelDiscardReview: review.cancelDiscard,

    openAddSentence: () => {
      if (selectedTheme && canAffordSentence()) setAddSentenceModal(true);
    },
    addSentenceModalProps: {
      isOpen: isAddSentenceModalOpen,
      englishPrompt: addSentencePrompt,
      isAdding: addition.isRunning,
      error: addition.error,
      onPromptChange: (prompt: string) => {
        setAddSentencePrompt(prompt);
        addition.reset();
      },
      onAdd: handleAddSentence,
      onClose: () => {
        if (!addition.isRunning) setAddSentenceModal(false);
      },
    },

    openSavedTheme,
    handleEditField,
    handleToggleFreeWord,
    handleEditFieldSave,
    handleEditFieldCancel: () => setEditField(null),
    handleDeleteRound: (roundIndex: number) =>
      setLocalRounds((rounds) => rounds.filter((_, index) => index !== roundIndex)),
    handleThemeNameChange: themeSelection.rename,
    handleVisibilityChange: themeSelection.changeVisibility,
    handleFriendsCanEditChange: (friendsCanEdit: boolean) =>
      themeSelection.changeFriendsCanEdit(friendsCanEdit),
    handleSave,
    handleCancel,
    confirmDiscard,
    cancelDiscard: () => setShowDiscardConfirm(false),
  } as const;
}
