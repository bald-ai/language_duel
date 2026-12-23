import { useState, useCallback, useRef } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import type { WordEntry } from "@/lib/types";
import type { LearningLanguage } from "@/lib/languages";
import type { EditedRow } from "@/lib/themes/languageVersions";
import type { WordType } from "@/lib/themes/wordTypes";
import { getErrorMessage } from "@/lib/errors";

interface ThemeActionsState {
  isCreating: boolean;
  isUpdating: boolean;
  isDeleting: boolean;
  isDuplicating: boolean;
  error: string | null;
}

export interface NewWordTheme {
  name: string;
  description: string;
  language: LearningLanguage;
  words: WordEntry[];
  wordType: WordType;
  saveRequestId?: string;
  visibility?: "private" | "shared";
  friendsCanEdit?: boolean;
}

export interface WordThemeChanges {
  name: string;
  language: LearningLanguage;
  words: EditedRow<WordEntry>[];
  /** Set once the player has said what happens to the other languages. */
  keepOtherLanguagesOnRename?: boolean;
  /** English texts of the words deleted in the editor. */
  removedPrompts: string[];
}

interface ActionResult {
  ok: boolean;
  error?: string;
  themeId?: Id<"themes">;
}

interface UpdateResult extends ActionResult {
  /** The theme as it was saved. */
  theme?: Doc<"themes"> | null;
}

export function useThemeActions() {
  const createTheme = useMutation(api.themes.createTheme);
  const updateTheme = useMutation(api.themes.updateTheme);
  const deleteThemeMutation = useMutation(api.themes.deleteTheme);
  const duplicateThemeMutation = useMutation(api.themes.duplicateTheme);

  const [state, setState] = useState<ThemeActionsState>({
    isCreating: false,
    isUpdating: false,
    isDeleting: false,
    isDuplicating: false,
    error: null,
  });

  const [deletingThemeId, setDeletingThemeId] = useState<Id<"themes"> | null>(null);
  const [duplicatingThemeId, setDuplicatingThemeId] = useState<Id<"themes"> | null>(null);
  const createInFlightRef = useRef(false);
  const updateInFlightRef = useRef(false);

  const create = useCallback(
    async (theme: NewWordTheme): Promise<ActionResult> => {
      if (createInFlightRef.current) return { ok: false, error: "Already creating" };
      createInFlightRef.current = true;
      setState((prev) => ({ ...prev, isCreating: true, error: null }));
      try {
        const themeId = await createTheme({ ...theme, contentType: "word" });
        setState((prev) => ({ ...prev, isCreating: false }));
        return { ok: true, themeId };
      } catch (e) {
        const msg = getErrorMessage(e, "Failed to create theme");
        setState((prev) => ({ ...prev, isCreating: false, error: msg }));
        return { ok: false, error: msg };
      } finally {
        createInFlightRef.current = false;
      }
    },
    [createTheme]
  );

  const update = useCallback(
    async (themeId: Id<"themes">, changes: WordThemeChanges): Promise<UpdateResult> => {
      if (updateInFlightRef.current) return { ok: false, error: "Already saving" };
      updateInFlightRef.current = true;
      setState((prev) => ({ ...prev, isUpdating: true, error: null }));
      try {
        const theme = await updateTheme({ themeId, ...changes });
        setState((prev) => ({ ...prev, isUpdating: false }));
        return { ok: true, theme };
      } catch (e) {
        const msg = getErrorMessage(e, "Failed to save theme");
        setState((prev) => ({ ...prev, isUpdating: false, error: msg }));
        return { ok: false, error: msg };
      } finally {
        updateInFlightRef.current = false;
      }
    },
    [updateTheme]
  );

  const remove = useCallback(
    async (themeId: Id<"themes">): Promise<ActionResult> => {
      if (deletingThemeId === themeId) return { ok: false, error: "Already deleting" };

      setState((prev) => ({ ...prev, isDeleting: true, error: null }));
      try {
        setDeletingThemeId(themeId);
        await deleteThemeMutation({ themeId });
        setState((prev) => ({ ...prev, isDeleting: false }));
        return { ok: true };
      } catch (e) {
        const msg = getErrorMessage(e, "Failed to delete theme");
        setState((prev) => ({ ...prev, isDeleting: false, error: msg }));
        return { ok: false, error: msg };
      } finally {
        setDeletingThemeId((current) => (current === themeId ? null : current));
      }
    },
    [deleteThemeMutation, deletingThemeId]
  );

  const duplicate = useCallback(
    async (themeId: Id<"themes">): Promise<ActionResult> => {
      if (duplicatingThemeId === themeId) return { ok: false, error: "Already duplicating" };

      setState((prev) => ({ ...prev, isDuplicating: true, error: null }));
      try {
        setDuplicatingThemeId(themeId);
        await duplicateThemeMutation({ themeId });
        setState((prev) => ({ ...prev, isDuplicating: false }));
        return { ok: true };
      } catch (e) {
        const msg = getErrorMessage(e, "Failed to duplicate theme");
        setState((prev) => ({ ...prev, isDuplicating: false, error: msg }));
        return { ok: false, error: msg };
      } finally {
        setDuplicatingThemeId((current) => (current === themeId ? null : current));
      }
    },
    [duplicateThemeMutation, duplicatingThemeId]
  );

  return {
    ...state,
    deletingThemeId,
    duplicatingThemeId,
    create,
    update,
    remove,
    duplicate,
  };
}
