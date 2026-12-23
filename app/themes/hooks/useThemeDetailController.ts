import { type Dispatch, type SetStateAction, useCallback, useState } from "react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel";
import type { ThemeWithOwner } from "@/convex/themes";
import type { WordEntry } from "@/lib/types";
import { isWordTheme } from "@/lib/themes/themeContent";
import { getThemeSaveErrorMessage } from "@/lib/themes/themeUiValidation";
import { areThemeWordsEqual } from "@/lib/themes/wordEditing";
import { DEFAULT_WORD_TYPE, VIEW_MODES, type ViewMode, type WordType } from "../constants";
import type { ThemeDetailTheme } from "../components/ThemeDetail";
import type { useThemeActions } from "./useThemeActions";
import { useThemeAudio } from "./useThemeAudio";
import {
  type SavedTheme,
  type ThemeDraftDetails,
  type ThemeSelection,
  useThemeSelection,
} from "./useThemeSelection";

export interface DeleteConfirmState {
  type: "theme" | "word";
  themeId?: Id<"themes">;
  themeName?: string;
  wordIndex?: number;
  wordName?: string;
}

export interface WordThemeDraft extends ThemeDraftDetails {
  words: WordEntry[];
  wordType: WordType;
}

interface UseThemeDetailControllerParams {
  setDeleteConfirm: Dispatch<SetStateAction<DeleteConfirmState | null>>;
  themeActions: ReturnType<typeof useThemeActions>;
  setViewMode: Dispatch<SetStateAction<ViewMode>>;
}

function toDetailTheme(
  selection: ThemeSelection<SavedTheme<"word">, WordThemeDraft>,
): ThemeDetailTheme | null {
  if (!selection) return null;
  return selection.kind === "saved"
    ? selection.theme
    : { ...selection.draft, isOwner: true, canEdit: true };
}

/** The open word theme and its unsaved edits. */
export function useThemeDetailController({
  setDeleteConfirm,
  themeActions,
  setViewMode,
}: UseThemeDetailControllerParams) {
  const themeSelection = useThemeSelection<SavedTheme<"word">, WordThemeDraft>();
  const { selection, select, isRenamed } = themeSelection;
  const [localWords, setLocalWords] = useState<WordEntry[]>([]);

  const selectedTheme = toDetailTheme(selection);
  const hasUnsavedChanges =
    selection?.kind === "unsaved" ||
    (selection?.kind === "saved" &&
      (isRenamed || !areThemeWordsEqual(localWords, selection.theme.words)));

  const audio = useThemeAudio({
    themeId: themeSelection.savedThemeId,
    canGenerate: selectedTheme?.canEdit ?? false,
    hasUnsavedChanges,
    itemLabel: "words",
    onRefreshed: (theme) => {
      if (theme.contentType !== "word") throw new Error("Word editor refresh requires a word theme");
      themeSelection.applyRefreshedTheme(theme);
      setLocalWords(theme.words);
    },
  });

  const openTheme = useCallback(
    (theme: ThemeWithOwner) => {
      if (!isWordTheme(theme)) throw new Error("Word editor requires a word theme");
      select({ kind: "saved", theme });
      setLocalWords(theme.words);
      setViewMode(VIEW_MODES.DETAIL);
    },
    [select, setViewMode],
  );

  const openDraft = (draft: WordThemeDraft) => {
    select({ kind: "unsaved", draft });
    setLocalWords(draft.words);
    setViewMode(VIEW_MODES.DETAIL);
  };

  const closeTheme = () => {
    select(null);
    setLocalWords([]);
    setViewMode(VIEW_MODES.LIST);
  };

  const handleDeleteTheme = useCallback(
    (themeId: Id<"themes">, themeName: string) => {
      setDeleteConfirm({ type: "theme", themeId, themeName });
    },
    [setDeleteConfirm],
  );

  const handleDeleteWord = (index: number) => {
    const word = localWords[index];
    if (!selectedTheme?.canEdit || !word) return;
    setDeleteConfirm({ type: "word", wordIndex: index, wordName: word.word });
  };

  const confirmDeleteWord = (deleteConfirm: DeleteConfirmState | null) => {
    if (deleteConfirm?.wordIndex === undefined) return;
    setLocalWords((words) => words.filter((_, index) => index !== deleteConfirm.wordIndex));
    setDeleteConfirm(null);
  };

  const handleSaveTheme = async () => {
    if (!selection || !selectedTheme?.canEdit || themeActions.isSaving) return;

    const saveErrorMessage = getThemeSaveErrorMessage(localWords);
    if (saveErrorMessage) {
      toast.error(saveErrorMessage);
      return;
    }

    const result =
      selection.kind === "unsaved"
        ? await themeActions.create({ ...selection.draft, contentType: "word", words: localWords })
        : await themeActions.update({
            themeId: selection.theme._id,
            name: selection.theme.name,
            words: localWords,
          });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    closeTheme();
    if (selection.kind === "unsaved") toast.success("Theme created successfully");
  };

  return {
    selectedTheme,
    selectedWordType: selectedTheme?.wordType ?? DEFAULT_WORD_TYPE,
    localWords,
    setLocalWords,
    hasUnsavedChanges,
    isUpdatingVisibility: themeSelection.isUpdatingVisibility,
    isUpdatingFriendsCanEdit: themeSelection.isUpdatingFriendsCanEdit,
    audio,
    openTheme,
    openDraft,
    closeTheme,
    handleThemeNameChange: themeSelection.rename,
    handleVisibilityChange: themeSelection.changeVisibility,
    handleFriendsCanEditChange: (friendsCanEdit: boolean) =>
      themeSelection.changeFriendsCanEdit(
        friendsCanEdit,
        friendsCanEdit ? "Friends can now edit this theme" : "Theme is now view-only for friends",
      ),
    handleDeleteTheme,
    handleDeleteWord,
    confirmDeleteWord,
    handleSaveTheme,
  };
}
