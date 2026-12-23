import {
  Dispatch,
  SetStateAction,
  useCallback,
  useMemo,
  useState,
} from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { ThemeWithOwner } from "@/convex/themes";
import type { WordEntry } from "@/lib/types";
import type { LearningLanguage } from "@/lib/languages";
import {
  getLanguagesAffectedByRenames,
  getLostEdits,
  getRemovedPrompts,
  projectThemeWords,
  toEditedRows,
  type EditedRow,
} from "@/lib/themes/languageVersions";
import { getThemeSaveErrorMessage } from "@/lib/themes/themeUiValidation";
import { isWordTheme } from "@/lib/themes/themeContent";
import { areThemeWordsEqual } from "@/lib/themes/wordEditing";
import { DEFAULT_WORD_TYPE, VIEW_MODES, type ViewMode } from "../constants";
import type { ThemeDetailTheme } from "../components/ThemeDetail";
import { getErrorMessage } from "@/lib/errors";
import { toast } from "sonner";
import type {
  DeleteConfirmState,
  SelectedThemeState,
} from "./themeControllerTypes";
import type { useThemeActions } from "./useThemeActions";
import { useLearningLanguage } from "./useLearningLanguage";
import {
  getEditorLanguage,
  getOtherLanguagesOfRow,
  getThemeLanguageProgress,
} from "../lib/themeLanguages";
import { warnAboutLostEdits } from "../lib/lostEditsWarning";

type ThemeActions = ReturnType<typeof useThemeActions>;

type UseThemeDetailControllerParams = {
  setDeleteConfirm: Dispatch<SetStateAction<DeleteConfirmState | null>>;
  themeActions: ThemeActions;
  setViewMode: Dispatch<SetStateAction<ViewMode>>;
};

export function useThemeDetailController(
  params: UseThemeDetailControllerParams,
) {
  const [selectedThemeState, setSelectedThemeState] =
    useState<SelectedThemeState>(null);
  const [localWords, setLocalWords] = useState<EditedRow<WordEntry>[]>([]);
  // Languages whose versions of a reworded item need a decision before saving.
  const [renamedLanguages, setRenamedLanguages] = useState<LearningLanguage[]>([]);
  const learningLanguage = useLearningLanguage();
  const [isUpdatingVisibility, setIsUpdatingVisibility] = useState(false);
  const [isUpdatingFriendsCanEdit, setIsUpdatingFriendsCanEdit] =
    useState(false);

  const updateVisibilityMutation = useMutation(
    api.themes.updateThemeVisibility,
  );
  const updateFriendsCanEditMutation = useMutation(
    api.themes.updateThemeFriendsCanEdit,
  );

  const selectedTheme = useMemo<ThemeDetailTheme | null>(() => {
    if (!selectedThemeState) return null;
    if (selectedThemeState.kind === "saved") {
      const saved = selectedThemeState.theme;
      if (!isWordTheme(saved)) throw new Error("Word editor requires a word theme");
      return {
        ...saved,
        words: projectThemeWords(saved.words, selectedThemeState.language),
      };
    }
    const draft = selectedThemeState.draft;
    return {
      name: draft.name,
      description: draft.description,
      words: draft.words,
      wordType: draft.wordType,
      visibility: draft.visibility,
      friendsCanEdit: draft.friendsCanEdit,
      isOwner: true,
      canEdit: true,
    };
  }, [selectedThemeState]);

  const language = getSelectionLanguage(selectedThemeState) ?? learningLanguage;
  const selectedWordType = selectedTheme === null ? DEFAULT_WORD_TYPE : selectedTheme.wordType;
  const persistedSelectedTheme = useMemo(() => {
    if (!selectedThemeState || selectedThemeState.kind === "unsaved")
      return null;
    return selectedThemeState.theme;
  }, [selectedThemeState]);

  const hasUnsavedThemeChanges = useMemo(() => {
    if (!selectedThemeState) return false;
    if (selectedThemeState.kind === "unsaved") return true;
    if (!persistedSelectedTheme) return false;

    if (selectedThemeState.theme.name !== persistedSelectedTheme.name) {
      return true;
    }

    const persistedWords = projectThemeWords(persistedSelectedTheme.words, language);
    return !areThemeWordsEqual(localWords, persistedWords);
  }, [language, localWords, persistedSelectedTheme, selectedThemeState]);

  const languageProgress = useMemo(
    () => (persistedSelectedTheme ? getThemeLanguageProgress(persistedSelectedTheme) : null),
    [persistedSelectedTheme],
  );

  const openTheme = useCallback(
    (theme: ThemeWithOwner) => {
      if (!isWordTheme(theme)) throw new Error("Word editor requires a word theme");
      const editorLanguage = getEditorLanguage(theme, learningLanguage);
      setSelectedThemeState({ kind: "saved", theme, language: editorLanguage });
      setLocalWords(toEditedRows(projectThemeWords(theme.words, editorLanguage)));
      params.setViewMode(VIEW_MODES.DETAIL);
    },
    [learningLanguage, params],
  );

  const handleSelectLanguage = useCallback(
    (nextLanguage: LearningLanguage) => {
      if (selectedThemeState?.kind !== "saved" || hasUnsavedThemeChanges) return;
      setSelectedThemeState({ ...selectedThemeState, language: nextLanguage });
      setLocalWords(
        toEditedRows(projectThemeWords(selectedThemeState.theme.words, nextLanguage)),
      );
    },
    [hasUnsavedThemeChanges, selectedThemeState],
  );

  const handleThemeNameChange = useCallback((name: string) => {
    setSelectedThemeState((prev) => {
      if (!prev) return null;
      if (prev.kind === "unsaved")
        return { kind: "unsaved", draft: { ...prev.draft, name } };
      return { ...prev, theme: { ...prev.theme, name } };
    });
  }, []);

  const canChangeSharing =
    selectedTheme !== null && selectedTheme.isOwner !== false;

  const handleVisibilityChange = useCallback(
    async (visibility: "private" | "shared") => {
      if (!canChangeSharing) return;

      if (selectedThemeState?.kind === "unsaved") {
        setSelectedThemeState({
          kind: "unsaved",
          draft: { ...selectedThemeState.draft, visibility },
        });
        return;
      }

      await persistSavedThemeSharing({
        selection: selectedThemeState,
        setPending: setIsUpdatingVisibility,
        write: (themeId) => updateVisibilityMutation({ themeId, visibility }),
        applyLocalUpdate: () =>
          setSelectedThemeState((prev) => {
            if (!prev || prev.kind !== "saved") return prev;
            return { ...prev, theme: { ...prev.theme, visibility } };
          }),
        successMessage: `Theme is now ${visibility}`,
        failureMessage: "Failed to update visibility",
      });
    },
    [canChangeSharing, selectedThemeState, updateVisibilityMutation],
  );

  const handleFriendsCanEditChange = useCallback(
    async (friendsCanEdit: boolean) => {
      if (!canChangeSharing) return;

      if (selectedThemeState?.kind === "unsaved") {
        setSelectedThemeState({
          kind: "unsaved",
          draft: { ...selectedThemeState.draft, friendsCanEdit },
        });
        return;
      }

      await persistSavedThemeSharing({
        selection: selectedThemeState,
        setPending: setIsUpdatingFriendsCanEdit,
        write: (themeId) =>
          updateFriendsCanEditMutation({ themeId, friendsCanEdit }),
        applyLocalUpdate: () =>
          setSelectedThemeState((prev) => {
            if (!prev || prev.kind !== "saved") return prev;
            return { ...prev, theme: { ...prev.theme, friendsCanEdit } };
          }),
        successMessage: friendsCanEdit
          ? "Friends can now edit this theme"
          : "Theme is now view-only for friends",
        failureMessage: "Failed to update edit permissions",
      });
    },
    [canChangeSharing, selectedThemeState, updateFriendsCanEditMutation],
  );

  const handleDeleteTheme = useCallback(
    (themeId: Id<"themes">, themeName: string) => {
      params.setDeleteConfirm({ type: "theme", themeId, themeName });
    },
    [params],
  );

  const handleDeleteWord = useCallback(
    (index: number) => {
      if (selectedTheme && selectedTheme.canEdit === false) return;

      const word = localWords[index];
      if (!word) return;
      params.setDeleteConfirm({
        type: "word",
        wordIndex: index,
        wordName: word.word,
        otherLanguages: persistedSelectedTheme
          ? getOtherLanguagesOfRow(persistedSelectedTheme, word, language)
          : [],
      });
    },
    [language, localWords, params, persistedSelectedTheme, selectedTheme],
  );

  const confirmDeleteWord = useCallback(
    (deleteConfirm: DeleteConfirmState | null) => {
      if (deleteConfirm?.wordIndex === undefined) return;
      setLocalWords((prev) =>
        prev.filter((_, idx) => idx !== deleteConfirm.wordIndex),
      );
      params.setDeleteConfirm(null);
    },
    [params],
  );

  const saveTheme = useCallback(
    async (keepOtherLanguagesOnRename?: boolean) => {
      if (!selectedTheme) return;
      setRenamedLanguages([]);
      const saved = await persistThemeChanges(
        selectedThemeState,
        selectedTheme,
        localWords,
        params.themeActions,
        keepOtherLanguagesOnRename,
      );
      applyThemeSaveResult(saved, () => {
        setSelectedThemeState(null);
        params.setViewMode(VIEW_MODES.LIST);
        setLocalWords([]);
      });
    },
    [localWords, params, selectedTheme, selectedThemeState],
  );

  const handleSaveTheme = useCallback(async () => {
    if (!selectedTheme || selectedTheme.canEdit === false) return;
    if (params.themeActions.isCreating || params.themeActions.isUpdating)
      return;

    const saveErrorMessage = getThemeSaveErrorMessage(localWords);
    if (saveErrorMessage) {
      toast.error(saveErrorMessage);
      return;
    }

    const affectedLanguages = persistedSelectedTheme
      ? getLanguagesAffectedByRenames(persistedSelectedTheme, localWords, language)
      : [];
    if (affectedLanguages.length > 0) {
      setRenamedLanguages(affectedLanguages);
      return;
    }
    await saveTheme();
  }, [language, localWords, params, persistedSelectedTheme, saveTheme, selectedTheme]);

  const handleCancelTheme = useCallback(() => {
    setSelectedThemeState(null);
    params.setViewMode(VIEW_MODES.LIST);
    setLocalWords([]);
  }, [params]);

  const resetSelection = useCallback(() => {
    setSelectedThemeState(null);
    setLocalWords([]);
  }, []);

  return {
    selectedThemeState,
    setSelectedThemeState,
    selectedTheme,
    selectedWordType,
    language,
    languageProgress,
    handleSelectLanguage,
    localWords,
    setLocalWords,
    renamedLanguages,
    cancelRename: () => setRenamedLanguages([]),
    saveWithRename: (keepOtherLanguages: boolean) => saveTheme(keepOtherLanguages),
    hasUnsavedThemeChanges,
    isUpdatingVisibility,
    isUpdatingFriendsCanEdit,
    openTheme,
    resetSelection,
    handleThemeNameChange,
    handleVisibilityChange,
    handleFriendsCanEditChange,
    handleDeleteTheme,
    handleDeleteWord,
    confirmDeleteWord,
    handleSaveTheme,
    handleCancelTheme,
  };
}

function getSelectionLanguage(selection: SelectedThemeState): LearningLanguage | null {
  if (!selection) return null;
  return selection.kind === "saved" ? selection.language : selection.draft.language;
}

type ThemeSaveOutcome = {
  result: Awaited<ReturnType<ThemeActions["update"]>>;
  failureMessage: string;
  successMessage?: string;
  /** See `getLostEdits`. */
  lostEdits?: string[];
};

async function persistThemeChanges(
  selection: SelectedThemeState,
  theme: ThemeDetailTheme,
  words: EditedRow<WordEntry>[],
  actions: ThemeActions,
  keepOtherLanguagesOnRename?: boolean,
): Promise<ThemeSaveOutcome | null> {
  if (selection?.kind === "unsaved") {
    const draft = selection.draft;
    return {
      result: await actions.create({
        name: theme.name,
        description: draft.description,
        language: draft.language,
        words,
        wordType: draft.wordType,
        saveRequestId: draft.saveRequestId,
        visibility: theme.visibility,
        friendsCanEdit: theme.friendsCanEdit ?? false,
      }),
      failureMessage: "Failed to create theme",
      successMessage: "Theme created successfully",
    };
  }
  if (selection?.kind !== "saved") return null;
  // `theme` holds the words as the editor opened them, in the selected language.
  const openedWords = theme.words;
  const result = await actions.update(selection.theme._id, {
    name: theme.name,
    language: selection.language,
    words,
    keepOtherLanguagesOnRename,
    removedPrompts: getRemovedPrompts(openedWords, words),
  });
  const savedTheme = result.theme;
  return {
    result,
    failureMessage: "Failed to save theme",
    lostEdits:
      savedTheme?.contentType === "word"
        ? getLostEdits<WordEntry>({
            openedRows: openedWords,
            rows: words,
            savedRows: projectThemeWords(savedTheme.words, selection.language),
            areRowsEqual: areThemeWordsEqual,
          })
        : [],
  };
}

function applyThemeSaveResult(
  saved: ThemeSaveOutcome | null,
  onSaved: () => void,
) {
  if (!saved) return;
  if (!saved.result.ok) {
    toast.error(saved.result.error || saved.failureMessage);
    return;
  }
  onSaved();
  if (saved.successMessage) toast.success(saved.successMessage);
  warnAboutLostEdits(saved.lostEdits ?? []);
}

async function persistSavedThemeSharing({
  selection,
  setPending,
  write,
  applyLocalUpdate,
  successMessage,
  failureMessage,
}: {
  selection: SelectedThemeState;
  setPending: Dispatch<SetStateAction<boolean>>;
  write: (themeId: Id<"themes">) => Promise<unknown>;
  applyLocalUpdate: () => void;
  successMessage: string;
  failureMessage: string;
}) {
  setPending(true);
  try {
    if (selection?.kind !== "saved") return;
    await write(selection.theme._id);
    applyLocalUpdate();
    toast.success(successMessage);
  } catch (error) {
    toast.error(getErrorMessage(error, failureMessage));
  } finally {
    setPending(false);
  }
}
