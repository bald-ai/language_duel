"use client";

import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { ThemeWithOwner } from "@/convex/themes";
import type { SentenceRoundInput } from "@/lib/themes/sentenceTypes";
import { getErrorMessage } from "@/lib/errors";
import { resolveLearningLanguage, type LearningLanguage } from "@/lib/languages";
import {
  getLanguagesAffectedByRenames,
  getLostEdits,
  getRemovedPrompts,
  projectSentenceRounds,
  toEditedRows,
  type EditedRow,
} from "@/lib/themes/languageVersions";
import { normalizeThemeName } from "@/lib/themes/serverValidation";
import { toggleSentenceFreeWordPosition } from "@/lib/themes/sentenceValidation";
import { getSentenceThemeSaveErrorMessage } from "@/lib/themes/themeUiValidation";
import { isSentenceTheme } from "@/lib/themes/themeContent";
import { areSentenceRoundsEqual } from "@/lib/themes/sentenceEditing";
import { hasMissingThemeTts } from "@/lib/themes/tts";
import { normalizeEnglishPrompt } from "@/lib/stringUtils";
import { useTTS } from "@/hooks/useTTS";
import {
  addLanguageSentenceRounds,
  addSentenceRound,
  generateMoreSentenceRounds,
  generateSentenceTheme,
  type GenerateSentenceThemeParams,
} from "@/lib/themes/api";
import {
  LLM_ADD_LANGUAGE_SENTENCES_CREDITS,
  LLM_ADD_SENTENCE_CREDITS,
  LLM_GENERATE_MORE_SENTENCES_CREDITS,
  LLM_SENTENCE_THEME_CREDITS,
} from "@/lib/credits/constants";
import { AI_CREDITS_EXHAUSTED_MESSAGE } from "@/lib/userFacingErrors";
import {
  DEFAULT_SENTENCE_GENERATION_ROUND_COUNT,
  SENTENCE_GENERATE_MORE_PICK_AND_PRUNE_ROUND_COUNT,
  SENTENCE_MAX_GENERATION_ROUND_COUNT,
  SENTENCE_MIN_GENERATION_ROUND_COUNT,
} from "@/lib/themes/sentenceConstants";
import type { SentenceThemeDetailTheme } from "../components/SentenceThemeDetail";
import type { SentenceRoundField } from "../components/SentenceRoundCard";
import type { PickAndPruneSentenceReviewProps } from "../components/PickAndPruneSentenceReview";
import { usePickAndPruneSentence } from "./usePickAndPruneSentence";
import { updateSentenceRoundField } from "../lib/sentenceRoundEditing";
import type { FunctionReturnType } from "convex/server";
import { readGenerationResult } from "../lib/generationResult";
import { useThemeTtsGeneration } from "./useThemeTtsGeneration";
import { createSaveRequestId } from "../lib/saveRequestId";
import {
  getEditorLanguage,
  getMissingTranslations,
  getOtherLanguagesOfRow,
  getThemeLanguageProgress,
  type ThemeLanguageProgress,
} from "../lib/themeLanguages";
import { warnAboutLostEdits } from "../lib/lostEditsWarning";
import { useAddThemeLanguage } from "./useAddThemeLanguage";

function getExistingTargetSentences(rounds: SentenceRoundInput[]): string[] {
  return rounds
    .map((round) => round.targetSentence.trim())
    .filter((targetSentence) => targetSentence.length > 0);
}

function getExistingEnglishPrompts(rounds: SentenceRoundInput[]): string[] {
  return rounds
    .map((round) => round.englishPrompt.trim())
    .filter((englishPrompt) => englishPrompt.length > 0);
}

function findDuplicateEnglishPrompt(
  englishPrompt: string,
  rounds: SentenceRoundInput[],
): string | null {
  const nextKey = normalizeEnglishPrompt(englishPrompt);
  if (nextKey === "") return null;

  const matchingRound = rounds.find(
    (round) => normalizeEnglishPrompt(round.englishPrompt) === nextKey,
  );
  return matchingRound?.englishPrompt ?? null;
}

export type SentenceSelectedState =
  | {
      kind: "saved";
      theme: Extract<ThemeWithOwner, { contentType: "sentence" }>;
      /** The language open in the editor. */
      language: LearningLanguage;
    }
  | {
      kind: "unsaved";
      draft: {
        name: string;
        description: string;
        /** The language the generated sentences are in. */
        language: LearningLanguage;
        rounds: SentenceRoundInput[];
        visibility: "private" | "shared";
        friendsCanEdit: boolean;
        saveRequestId: string;
      };
    }
  | null;

function getSelectionLanguage(selection: SentenceSelectedState): LearningLanguage | null {
  if (!selection) return null;
  return selection.kind === "saved" ? selection.language : selection.draft.language;
}

export type SentenceEditField = {
  roundIndex: number;
  field: SentenceRoundField;
  distractorIndex?: number;
  initialValue: string;
};

/**
 * Metadata held during sentence Pick & Prune review. New-theme review carries
 * the future draft fields; existing-theme review only needs to remember that
 * kept rounds should append to the current local theme.
 */
type SentenceReviewDraft =
  | {
      kind: "new-theme";
      name: string;
      description: string;
      language: LearningLanguage;
      visibility: "private" | "shared";
      friendsCanEdit: boolean;
      saveRequestId: string;
    }
  | { kind: "existing-theme" };

export interface SentenceThemeGenerationInput {
  themeName: string;
  themePrompt: string;
  targetRoundCount: number;
  language: LearningLanguage;
}

interface UseSentenceThemeControllerReturn {
  /** True when sentence-theme UI should be visible (selected or editing). */
  isActive: boolean;
  selectedState: SentenceSelectedState;
  selectedTheme: SentenceThemeDetailTheme | null;
  localRounds: EditedRow<SentenceRoundInput>[];
  /** The language open in the editor. */
  language: LearningLanguage;
  /** Per-language progress of a saved theme; null while it is still a draft. */
  languageProgress: ThemeLanguageProgress[] | null;
  hasUnsavedSentenceChanges: boolean;
  handleSelectLanguage: (language: LearningLanguage) => void;
  /** Items of the saved theme still to be written in the open language. */
  missingPrompts: string[];
  addLanguage: { isAdding: boolean; error: string | null; addNextBatch: () => Promise<void> };
  /** Languages whose versions of a reworded sentence need a decision before saving. */
  renamedLanguages: LearningLanguage[];
  cancelRename: () => void;
  saveWithRename: (keepOtherLanguages: boolean) => Promise<void>;
  /** A sentence waiting for its delete to be confirmed, because other languages lose it too. */
  roundDelete: { englishPrompt: string; otherLanguages: LearningLanguage[] } | null;
  confirmDeleteRound: () => void;
  cancelDeleteRound: () => void;
  editField: SentenceEditField | null;
  isSaving: boolean;
  isGenerating: boolean;
  isAddSentenceModalOpen: boolean;
  addSentenceModalProps: {
    isOpen: boolean;
    englishPrompt: string;
    language: LearningLanguage;
    isAdding: boolean;
    error: string | null;
    onPromptChange: (value: string) => void;
    onAdd: () => Promise<void>;
    onClose: () => void;
  };
  /** True while a theme-level TTS generation run is in flight. */
  isGeneratingTTS: boolean;
  /** True when every local round already has pre-generated audio. */
  isTTSUpToDate: boolean;
  /** Play key of the sentence row whose audio is currently playing, if any. */
  playingRoundKey: string | null;
  isGenerateModalOpen: boolean;
  isGenerateMoreModalOpen: boolean;
  generationError: string | null;
  /** True when the cancel-confirm modal is open. */
  showDiscardConfirm: boolean;
  /** "new-theme" for unsaved drafts, "existing-theme" for saved edits. */
  discardReviewKind: "new-theme" | "existing-theme";

  /** True while the post-generation Pick & Prune review is on screen. */
  isReviewActive: boolean;
  /** Whether the current review creates a draft or appends to an existing theme. */
  reviewKind: "new-theme" | "existing-theme";
  /** Props for the sentence Pick & Prune review screen. */
  reviewProps: PickAndPruneSentenceReviewProps;
  /** True when the review's discard-confirm modal is open. */
  reviewDiscardConfirm: boolean;
  confirmDiscardReview: () => void;
  cancelDiscardReview: () => void;

  openSavedTheme: (theme: ThemeWithOwner) => void;
  openGenerateModal: () => void;
  closeGenerateModal: () => void;
  generateAndReview: (params: SentenceThemeGenerationInput) => Promise<void>;
  /** The language a new theme starts in unless another is picked. */
  learningLanguage: LearningLanguage;

  openGenerateMoreModal: () => void;
  closeGenerateMoreModal: () => void;
  generateMoreAndReview: () => Promise<void>;

  handleGenerateSentenceTTS: () => Promise<void>;
  handlePlaySentenceTTS: (
    roundIndex: number,
    targetSentence: string,
    storageId?: SentenceRoundInput["ttsStorageId"],
  ) => void;

  handleAddManualRound: () => void;
  handleEditField: (
    roundIndex: number,
    field: SentenceRoundField,
    distractorIndex?: number,
  ) => void;
  handleToggleFreeWord: (roundIndex: number, tokenIndex: number) => void;
  handleEditFieldSave: (nextValue: string) => void;
  handleEditFieldCancel: () => void;
  handleDeleteRound: (index: number) => void;
  handleThemeNameChange: (name: string) => void;
  handleSave: () => Promise<void>;
  handleCancel: () => void;
  /** Confirm the discard — actually wipes the draft/edits and exits. */
  confirmDiscard: () => void;
  /** Close the discard-confirm modal without discarding. */
  cancelDiscard: () => void;
  handleVisibilityChange: (visibility: "private" | "shared") => Promise<void>;
  handleFriendsCanEditChange: (canEdit: boolean) => Promise<void>;

  reset: () => void;
}

export function useSentenceThemeController(params: {
  onAfterSave: () => void;
  onAfterCancel: () => void;
}): UseSentenceThemeControllerReturn {
  const [selectedState, setSelectedState] =
    useState<SentenceSelectedState>(null);
  const [localRounds, setLocalRounds] = useState<EditedRow<SentenceRoundInput>[]>([]);
  const [renamedLanguages, setRenamedLanguages] = useState<LearningLanguage[]>([]);
  const [roundDeleteIndex, setRoundDeleteIndex] = useState<number | null>(null);
  const [editField, setEditField] = useState<SentenceEditField | null>(null);
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [isGenerateMoreModalOpen, setIsGenerateMoreModalOpen] = useState(false);
  const [isAddSentenceModalOpen, setIsAddSentenceModalOpen] = useState(false);
  const [addSentencePrompt, setAddSentencePrompt] = useState("");
  const [addSentenceError, setAddSentenceError] = useState<string | null>(null);
  const [isAddingSentence, setIsAddingSentence] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [savedThemeNameBaseline, setSavedThemeNameBaseline] = useState<
    string | null
  >(null);
  // Post-generation Pick & Prune review: `reviewDraft` carries the theme
  // metadata while the generated rounds sit in the prune hook for review.
  const [reviewDraft, setReviewDraft] = useState<SentenceReviewDraft | null>(
    null,
  );
  const pickAndPrune = usePickAndPruneSentence();

  const currentUser = useQuery(api.users.getCurrentUser);
  const learningLanguage = resolveLearningLanguage(currentUser);
  const savedTheme = selectedState?.kind === "saved" ? selectedState.theme : null;
  const language = getSelectionLanguage(selectedState) ?? learningLanguage;
  const createTheme = useMutation(api.themes.createTheme);
  const updateTheme = useMutation(api.themes.updateTheme);
  const updateVisibility = useMutation(api.themes.updateThemeVisibility);
  const updateFriendsCanEdit = useMutation(
    api.themes.updateThemeFriendsCanEdit,
  );
  const { playTTS, playingWordKey } = useTTS();

  const selectedTheme = useMemo<SentenceThemeDetailTheme | null>(() => {
    if (!selectedState) return null;
    if (selectedState.kind === "saved") {
      const theme = selectedState.theme;
      return {
        name: theme.name,
        description: theme.description,
        rounds: projectSentenceRounds(theme.sentenceRounds, selectedState.language),
        visibility: theme.visibility,
        friendsCanEdit: theme.friendsCanEdit,
        ownerNickname: theme.ownerNickname,
        ownerDiscriminator: theme.ownerDiscriminator,
        isOwner: theme.isOwner,
        canEdit: theme.canEdit,
      };
    }
    const draft = selectedState.draft;
    return {
      name: draft.name,
      description: draft.description,
      rounds: draft.rounds,
      visibility: draft.visibility,
      friendsCanEdit: draft.friendsCanEdit,
      isOwner: true,
      canEdit: true,
    };
  }, [selectedState]);

  const reset = useCallback(() => {
    setSelectedState(null);
    setLocalRounds([]);
    setEditField(null);
    setSavedThemeNameBaseline(null);
  }, []);

  const ensureLlmCredits = useCallback(
    (cost: number, signInMessage: string) => {
      if (currentUser === undefined) {
        toast.error("Credits are still loading. Try again.");
        return false;
      }
      if (!currentUser) {
        toast.error(signInMessage);
        return false;
      }
      if (currentUser.llmCreditsRemaining < cost) {
        toast.error(AI_CREDITS_EXHAUSTED_MESSAGE);
        return false;
      }
      return true;
    },
    [currentUser],
  );

  const openSavedTheme = useCallback((theme: ThemeWithOwner) => {
    if (!isSentenceTheme(theme)) return;
    const editorLanguage = getEditorLanguage(theme, learningLanguage);
    setSelectedState({ kind: "saved", theme, language: editorLanguage });
    setSavedThemeNameBaseline(theme.name);
    setLocalRounds(toEditedRows(projectSentenceRounds(theme.sentenceRounds, editorLanguage)));
    setEditField(null);
  }, [learningLanguage]);

  const openGenerateModal = useCallback(() => {
    if (
      !ensureLlmCredits(
        LLM_SENTENCE_THEME_CREDITS,
        "Please sign in to generate themes.",
      )
    )
      return;
    setGenerationError(null);
    setIsGenerateModalOpen(true);
  }, [ensureLlmCredits]);

  const closeGenerateModal = useCallback(() => {
    if (isGenerating) return;
    setIsGenerateModalOpen(false);
    setGenerationError(null);
  }, [isGenerating]);

  const generateAndReview = useCallback(
    async (input: SentenceThemeGenerationInput) => {
      if (!input.themeName.trim()) return;
      if (
        !ensureLlmCredits(
          LLM_SENTENCE_THEME_CREDITS,
          "Please sign in to generate themes.",
        )
      )
        return;
      // Clamp the user-chosen target into the supported 5-15 range so a
      // tampered client can't request an absurd generation size.
      const safeTarget = Math.min(
        SENTENCE_MAX_GENERATION_ROUND_COUNT,
        Math.max(SENTENCE_MIN_GENERATION_ROUND_COUNT, input.targetRoundCount),
      );
      setIsGenerating(true);
      setGenerationError(null);
      try {
        const params: GenerateSentenceThemeParams = {
          language: input.language,
          themeName: input.themeName.trim(),
          themePrompt: input.themePrompt.trim() || undefined,
          // Always over-generate 2× so the user can review and prune.
          roundCount: safeTarget * 2,
        };
        const result = readGenerationResult(await generateSentenceTheme(params), "Generation failed");
        if (!result.ok) {
          setGenerationError(result.error);
          return;
        }
        setIsGenerateModalOpen(false);
        // Hand the over-generated rounds to the Pick & Prune review; the kept
        // rounds become the unsaved draft once the user clicks Continue.
        setReviewDraft({
          kind: "new-theme",
          name: normalizeThemeName(input.themeName),
          description: `Generated sentence theme for: ${input.themeName.trim()}`,
          language: input.language,
          visibility: "private",
          friendsCanEdit: false,
          saveRequestId: createSaveRequestId(),
        });
        pickAndPrune.initialize(result.data);
      } catch (error) {
        setGenerationError(getErrorMessage(error, "Generation failed"));
      } finally {
        setIsGenerating(false);
      }
    },
    [ensureLlmCredits, pickAndPrune],
  );

  const handleContinueReview = useCallback(() => {
    if (!reviewDraft) return;
    const keptRounds = pickAndPrune.getActiveRounds();
    if (keptRounds.length === 0) return;

    if (reviewDraft.kind === "existing-theme") {
      setLocalRounds((previous) => [...previous, ...keptRounds]);
      pickAndPrune.clear();
      setReviewDraft(null);
      return;
    }

    setSelectedState({
      kind: "unsaved",
      draft: {
        name: reviewDraft.name,
        description: reviewDraft.description,
        language: reviewDraft.language,
        rounds: keptRounds,
        visibility: reviewDraft.visibility,
        friendsCanEdit: reviewDraft.friendsCanEdit,
        saveRequestId: reviewDraft.saveRequestId,
      },
    });
    setLocalRounds(
      keptRounds.map((round) => ({
        englishPrompt: round.englishPrompt,
        targetSentence: round.targetSentence,
        wordMeanings: round.wordMeanings ? [...round.wordMeanings] : undefined,
        freeWordPositions: round.freeWordPositions
          ? [...round.freeWordPositions]
          : undefined,
        distractors: [...round.distractors],
      })),
    );
    pickAndPrune.clear();
    setReviewDraft(null);
  }, [pickAndPrune, reviewDraft]);

  const requestDiscardReview = useCallback(() => {
    pickAndPrune.requestDiscard();
  }, [pickAndPrune]);

  const confirmDiscardReview = useCallback(() => {
    const isExistingThemeReview = reviewDraft?.kind === "existing-theme";
    pickAndPrune.clear();
    setReviewDraft(null);
    if (isExistingThemeReview) return;
    params.onAfterCancel();
  }, [params, pickAndPrune, reviewDraft]);

  const cancelDiscardReview = useCallback(() => {
    pickAndPrune.cancelDiscard();
  }, [pickAndPrune]);

  const openGenerateMoreModal = useCallback(() => {
    if (!selectedTheme) return;
    if (
      !ensureLlmCredits(LLM_GENERATE_MORE_SENTENCES_CREDITS, "Please sign in.")
    )
      return;
    setGenerationError(null);
    setIsGenerateMoreModalOpen(true);
  }, [ensureLlmCredits, selectedTheme]);

  const closeGenerateMoreModal = useCallback(() => {
    if (isGenerating) return;
    setIsGenerateMoreModalOpen(false);
    setGenerationError(null);
  }, [isGenerating]);

  const generateMoreAndReview = useCallback(async () => {
    if (!selectedTheme) return;
    if (
      !ensureLlmCredits(LLM_GENERATE_MORE_SENTENCES_CREDITS, "Please sign in.")
    )
      return;
    setIsGenerating(true);
    setGenerationError(null);
    try {
      const result = readGenerationResult(await generateMoreSentenceRounds({
        language,
        themeName: selectedTheme.name,
        // Match the initial generation's review-first pattern: generate a
        // larger batch, then append only the rounds kept in Pick & Prune.
        roundCount: SENTENCE_GENERATE_MORE_PICK_AND_PRUNE_ROUND_COUNT,
        existingTargetSentences: getExistingTargetSentences(localRounds),
      }), "Failed to generate more rounds");
      if (!result.ok) {
        setGenerationError(result.error);
        return;
      }
      setReviewDraft({ kind: "existing-theme" });
      pickAndPrune.initialize(result.data);
      setIsGenerateMoreModalOpen(false);
    } catch (error) {
      setGenerationError(
        getErrorMessage(error, "Failed to generate more rounds"),
      );
    } finally {
      setIsGenerating(false);
    }
  }, [ensureLlmCredits, language, localRounds, pickAndPrune, selectedTheme]);

  // Unsaved local edits vs the persisted saved theme. Used to gate TTS
  // generation, which must run against the saved sentences (otherwise the
  // post-generation refresh would discard the unsaved edits). Mirrors the
  // word controller's `hasUnsavedThemeChanges`.
  const hasUnsavedSentenceChanges = useMemo(() => {
    if (!selectedState) return false;
    if (selectedState.kind === "unsaved") return true;
    if (
      savedThemeNameBaseline !== null &&
      selectedState.theme.name !== savedThemeNameBaseline
    ) {
      return true;
    }
    const savedRounds = projectSentenceRounds(
      selectedState.theme.sentenceRounds,
      selectedState.language,
    );
    return !areSentenceRoundsEqual(localRounds, savedRounds);
  }, [localRounds, savedThemeNameBaseline, selectedState]);

  const isTTSUpToDate = useMemo(
    () => !hasMissingThemeTts(localRounds),
    [localRounds],
  );

  const applyRefreshedSentenceTheme = useCallback(
    (refreshedTheme: FunctionReturnType<typeof api.themes.getTheme>) => {
      if (refreshedTheme && isSentenceTheme(refreshedTheme)) {
        setSavedThemeNameBaseline(refreshedTheme.name);
        setSelectedState((prev) => {
          if (!prev || prev.kind !== "saved") return prev;
          return { ...prev, theme: { ...prev.theme, ...refreshedTheme } };
        });
        setLocalRounds(
          toEditedRows(projectSentenceRounds(refreshedTheme.sentenceRounds, language)),
        );
      }
    },
    [language],
  );

  const languageProgress = useMemo(
    () => (savedTheme ? getThemeLanguageProgress(savedTheme) : null),
    [savedTheme],
  );

  const handleSelectLanguage = useCallback(
    (nextLanguage: LearningLanguage) => {
      if (selectedState?.kind !== "saved" || hasUnsavedSentenceChanges) return;
      setSelectedState({ ...selectedState, language: nextLanguage });
      setLocalRounds(
        toEditedRows(projectSentenceRounds(selectedState.theme.sentenceRounds, nextLanguage)),
      );
    },
    [hasUnsavedSentenceChanges, selectedState],
  );

  const missingTranslations = useMemo(
    () => (savedTheme ? getMissingTranslations(savedTheme, localRounds, language) : []),
    [language, localRounds, savedTheme],
  );
  const addLanguage = useAddThemeLanguage<SentenceRoundInput>({
    missingTranslations,
    editorKey: `${savedTheme?._id ?? "draft"}:${language}`,
    requestRows: (references) =>
      addLanguageSentenceRounds({
        language,
        themeName: selectedTheme?.name ?? "",
        references,
      }),
    ensureCredits: () =>
      ensureLlmCredits(
        LLM_ADD_LANGUAGE_SENTENCES_CREDITS,
        "Please sign in to add a language.",
      ),
    appendRows: (rows) =>
      setLocalRounds((previous) => [...previous, ...toEditedRows(rows)]),
  });

  const { isGeneratingTTS, generate: handleGenerateSentenceTTS } = useThemeTtsGeneration({
    themeId: savedTheme?._id ?? null,
    language,
    canGenerate: Boolean(selectedTheme && selectedTheme.canEdit !== false),
    hasUnsavedChanges: hasUnsavedSentenceChanges,
    itemLabel: "sentences",
    applyRefreshedTheme: applyRefreshedSentenceTheme,
  });

  const handlePlaySentenceTTS = useCallback(
    (
      roundIndex: number,
      targetSentence: string,
      storageId?: SentenceRoundInput["ttsStorageId"],
    ) => {
      if (!targetSentence) return;
      const savedThemeId =
        selectedState?.kind === "saved" ? selectedState.theme._id : undefined;
      void playTTS(`sentence-round-tts-${roundIndex}`, targetSentence, {
        storageId,
        themeId: savedThemeId,
      });
    },
    [playTTS, selectedState],
  );

  const closeAddSentenceModal = useCallback(() => {
    if (isAddingSentence) return;
    setIsAddSentenceModalOpen(false);
    setAddSentencePrompt("");
    setAddSentenceError(null);
  }, [isAddingSentence]);

  const handleAddManualRound = useCallback(() => {
    if (!selectedTheme) return;
    if (
      !ensureLlmCredits(
        LLM_ADD_SENTENCE_CREDITS,
        "Please sign in to add sentences.",
      )
    )
      return;
    setAddSentencePrompt("");
    setAddSentenceError(null);
    setIsAddSentenceModalOpen(true);
  }, [ensureLlmCredits, selectedTheme]);

  const validateAddSentencePrompt = useCallback(
    (englishPrompt: string) => {
      if (!englishPrompt) return false;

      const duplicatePrompt = findDuplicateEnglishPrompt(
        englishPrompt,
        localRounds,
      );
      if (duplicatePrompt) {
        setAddSentenceError(
          `"${englishPrompt}" already exists in this theme as "${duplicatePrompt}"`,
        );
        return false;
      }

      return true;
    },
    [localRounds],
  );

  const handleAddSentenceRound = useCallback(async () => {
    if (!selectedTheme) return;
    const englishPrompt = addSentencePrompt.trim();
    if (!validateAddSentencePrompt(englishPrompt)) return;

    if (
      !ensureLlmCredits(
        LLM_ADD_SENTENCE_CREDITS,
        "Please sign in to add sentences.",
      )
    )
      return;

    setIsAddingSentence(true);
    setAddSentenceError(null);
    try {
      const result = readGenerationResult(await addSentenceRound({
        language,
        themeName: selectedTheme.name,
        englishPrompt,
        existingEnglishPrompts: getExistingEnglishPrompts(localRounds),
        existingTargetSentences: getExistingTargetSentences(localRounds),
      }), "Failed to generate sentence");

      if (!result.ok) {
        setAddSentenceError(result.error);
        return;
      }

      setLocalRounds((previous) => [...previous, result.data]);
      setAddSentencePrompt("");
      setIsAddSentenceModalOpen(false);
    } catch (error) {
      setAddSentenceError(
        getErrorMessage(error, "Failed to generate sentence"),
      );
    } finally {
      setIsAddingSentence(false);
    }
  }, [
    addSentencePrompt,
    ensureLlmCredits,
    language,
    localRounds,
    selectedTheme,
    validateAddSentencePrompt,
  ]);

  const handleEditField = useCallback(
    (
      roundIndex: number,
      field: SentenceRoundField,
      distractorIndex?: number,
    ) => {
      const round = localRounds[roundIndex];
      if (!round) return;
      const currentValue =
        field === "english"
          ? round.englishPrompt
          : field === "target"
            ? round.targetSentence
            : (round.distractors[distractorIndex ?? 0] ?? "");
      setEditField({
        roundIndex,
        field,
        distractorIndex,
        initialValue: currentValue,
      });
    },
    [localRounds],
  );

  const handleToggleFreeWord = useCallback(
    (roundIndex: number, tokenIndex: number) => {
      setLocalRounds((previous) => {
        const next = [...previous];
        const round = next[roundIndex];
        if (!round) return previous;
        next[roundIndex] = {
          ...round,
          freeWordPositions: toggleSentenceFreeWordPosition(
            round.targetSentence,
            round.freeWordPositions,
            tokenIndex,
          ),
        };
        return next;
      });
    },
    [],
  );

  const handleEditFieldSave = useCallback(
    (nextValue: string) => {
      if (!editField) return;
      setLocalRounds((previous) => {
        const next = [...previous];
        const round = next[editField.roundIndex];
        if (!round) return previous;
        next[editField.roundIndex] = updateSentenceRoundField(
          round,
          editField,
          nextValue,
        );
        return next;
      });
      setEditField(null);
    },
    [editField],
  );

  const handleEditFieldCancel = useCallback(() => {
    setEditField(null);
  }, []);

  const deleteRound = useCallback((index: number) => {
    setLocalRounds((previous) => previous.filter((_, idx) => idx !== index));
  }, []);

  const getRoundLanguages = (index: number): LearningLanguage[] => {
    const round = localRounds[index];
    return savedTheme && round ? getOtherLanguagesOfRow(savedTheme, round, language) : [];
  };

  // Deleting is immediate unless other languages lose the sentence as well.
  const handleDeleteRound = (index: number) => {
    if (getRoundLanguages(index).length > 0) setRoundDeleteIndex(index);
    else deleteRound(index);
  };

  const roundDelete =
    roundDeleteIndex === null
      ? null
      : {
          englishPrompt: localRounds[roundDeleteIndex]?.englishPrompt ?? "",
          otherLanguages: getRoundLanguages(roundDeleteIndex),
        };

  const confirmDeleteRound = () => {
    if (roundDeleteIndex !== null) deleteRound(roundDeleteIndex);
    setRoundDeleteIndex(null);
  };

  const handleThemeNameChange = useCallback((name: string) => {
    setSelectedState((previous) => {
      if (!previous) return previous;
      if (previous.kind === "unsaved") {
        return { kind: "unsaved", draft: { ...previous.draft, name } };
      }
      return { ...previous, theme: { ...previous.theme, name } };
    });
  }, []);

  const saveTheme = useCallback(
    async (keepOtherLanguagesOnRename?: boolean) => {
      if (!selectedState) return;
      setRenamedLanguages([]);
      setIsSaving(true);
      try {
        if (selectedState.kind === "unsaved") {
          await createTheme({
            name: selectedState.draft.name,
            description: selectedState.draft.description,
            contentType: "sentence",
            language: selectedState.draft.language,
            sentenceRounds: localRounds,
            visibility: selectedState.draft.visibility,
            friendsCanEdit: selectedState.draft.friendsCanEdit,
            saveRequestId: selectedState.draft.saveRequestId,
          });
          toast.success("Sentence theme created");
        } else {
          const openedRounds = projectSentenceRounds(
            selectedState.theme.sentenceRounds,
            selectedState.language,
          );
          const saved = await updateTheme({
            themeId: selectedState.theme._id,
            name: selectedState.theme.name,
            language: selectedState.language,
            sentenceRounds: localRounds,
            keepOtherLanguagesOnRename,
            removedPrompts: getRemovedPrompts(openedRounds, localRounds),
          });
          if (saved?.contentType === "sentence") {
            warnAboutLostEdits(
              getLostEdits<SentenceRoundInput>({
                openedRows: openedRounds,
                rows: localRounds,
                savedRows: projectSentenceRounds(saved.sentenceRounds, selectedState.language),
                areRowsEqual: areSentenceRoundsEqual,
              }),
            );
          }
        }
        reset();
        params.onAfterSave();
      } catch (error) {
        toast.error(getErrorMessage(error, "Failed to save sentence theme"));
      } finally {
        setIsSaving(false);
      }
    },
    [createTheme, localRounds, params, reset, selectedState, updateTheme],
  );

  const handleSave = useCallback(async () => {
    if (!selectedState) return;
    const saveError = getSentenceThemeSaveErrorMessage(localRounds);
    if (saveError) {
      toast.error(saveError);
      return;
    }
    const affectedLanguages = savedTheme
      ? getLanguagesAffectedByRenames(savedTheme, localRounds, language)
      : [];
    if (affectedLanguages.length > 0) {
      setRenamedLanguages(affectedLanguages);
      return;
    }
    await saveTheme();
  }, [language, localRounds, savedTheme, saveTheme, selectedState]);

  const handleCancel = useCallback(() => {
    if (!selectedState) return;
    // Only guard real work: with no unsaved edits there is nothing to lose, so
    // close immediately. When edits exist, bail through the confirm modal so a
    // ~20-round draft (or a saved-theme edit) is never wiped on a stray tap.
    if (!hasUnsavedSentenceChanges) {
      reset();
      params.onAfterCancel();
      return;
    }
    setShowDiscardConfirm(true);
  }, [selectedState, hasUnsavedSentenceChanges, reset, params]);

  const confirmDiscard = useCallback(() => {
    setShowDiscardConfirm(false);
    reset();
    params.onAfterCancel();
  }, [params, reset]);

  const cancelDiscard = useCallback(() => {
    setShowDiscardConfirm(false);
  }, []);

  const discardReviewKind: "new-theme" | "existing-theme" =
    selectedState?.kind === "unsaved" ? "new-theme" : "existing-theme";

  const handleVisibilityChange = useCallback(
    async (visibility: "private" | "shared") => {
      if (!selectedState) return;
      if (selectedState.kind === "unsaved") {
        setSelectedState({
          kind: "unsaved",
          draft: { ...selectedState.draft, visibility },
        });
        return;
      }
      try {
        await updateVisibility({
          themeId: selectedState.theme._id,
          visibility,
        });
        setSelectedState({
          ...selectedState,
          theme: { ...selectedState.theme, visibility },
        });
        toast.success(`Theme is now ${visibility}`);
      } catch (error) {
        toast.error(getErrorMessage(error, "Failed to update visibility"));
      }
    },
    [selectedState, updateVisibility],
  );

  const handleFriendsCanEditChange = useCallback(
    async (friendsCanEdit: boolean) => {
      if (!selectedState) return;
      if (selectedState.kind === "unsaved") {
        setSelectedState({
          kind: "unsaved",
          draft: { ...selectedState.draft, friendsCanEdit },
        });
        return;
      }
      try {
        await updateFriendsCanEdit({
          themeId: selectedState.theme._id,
          friendsCanEdit,
        });
        setSelectedState({
          ...selectedState,
          theme: { ...selectedState.theme, friendsCanEdit },
        });
      } catch (error) {
        toast.error(
          getErrorMessage(error, "Failed to update edit permissions"),
        );
      }
    },
    [selectedState, updateFriendsCanEdit],
  );

  const isReviewActive = reviewDraft !== null;
  const reviewKind: "new-theme" | "existing-theme" =
    reviewDraft?.kind ?? "new-theme";
  const reviewProps: PickAndPruneSentenceReviewProps = {
    reviewKind,
    activeRounds: pickAndPrune.activeRounds,
    removedRounds: pickAndPrune.removedRounds,
    removedOpen: pickAndPrune.removedOpen,
    onRemovedOpenChange: pickAndPrune.setRemovedOpen,
    onRemove: pickAndPrune.removeRound,
    onRestore: pickAndPrune.restoreRound,
    onContinue: handleContinueReview,
    onCancel: requestDiscardReview,
  };

  const addSentenceModalProps = {
    isOpen: isAddSentenceModalOpen,
    englishPrompt: addSentencePrompt,
    language,
    isAdding: isAddingSentence,
    error: addSentenceError,
    onPromptChange: (value: string) => {
      setAddSentencePrompt(value);
      setAddSentenceError(null);
    },
    onAdd: handleAddSentenceRound,
    onClose: closeAddSentenceModal,
  };

  const isActive =
    selectedState !== null || isGenerateModalOpen || isReviewActive;

  return {
    isActive,
    selectedState,
    selectedTheme,
    localRounds,
    language,
    languageProgress,
    hasUnsavedSentenceChanges,
    handleSelectLanguage,
    missingPrompts: missingTranslations.map(({ english }) => english),
    addLanguage,
    renamedLanguages,
    cancelRename: () => setRenamedLanguages([]),
    saveWithRename: (keepOtherLanguages: boolean) => saveTheme(keepOtherLanguages),
    roundDelete,
    confirmDeleteRound,
    cancelDeleteRound: () => setRoundDeleteIndex(null),
    learningLanguage,
    editField,
    isSaving,
    isGenerating,
    isAddSentenceModalOpen,
    addSentenceModalProps,
    isGeneratingTTS,
    isTTSUpToDate,
    playingRoundKey: playingWordKey,
    isGenerateModalOpen,
    isGenerateMoreModalOpen,
    generationError,
    showDiscardConfirm,
    discardReviewKind,

    isReviewActive,
    reviewKind,
    reviewProps,
    reviewDiscardConfirm: pickAndPrune.showDiscardConfirm,
    confirmDiscardReview,
    cancelDiscardReview,

    openSavedTheme,
    openGenerateModal,
    closeGenerateModal,
    generateAndReview,
    openGenerateMoreModal,
    closeGenerateMoreModal,
    generateMoreAndReview,

    handleGenerateSentenceTTS,
    handlePlaySentenceTTS,

    handleAddManualRound,
    handleEditField,
    handleToggleFreeWord,
    handleEditFieldSave,
    handleEditFieldCancel,
    handleDeleteRound,
    handleThemeNameChange,
    handleSave,
    handleCancel,
    confirmDiscard,
    cancelDiscard,
    handleVisibilityChange,
    handleFriendsCanEditChange,

    reset,
  };
}

// Re-exports so the page wiring can compose without long type imports.
export type { SentenceRoundField } from "../components/SentenceRoundCard";
export { DEFAULT_SENTENCE_GENERATION_ROUND_COUNT };
