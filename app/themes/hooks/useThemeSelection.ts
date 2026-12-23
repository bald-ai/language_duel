import { useCallback, useState } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { ThemeWithOwner } from "@/convex/themes";
import { getErrorMessage } from "@/lib/errors";

export type ThemeVisibility = "private" | "shared";

export interface ThemeDraftDetails {
  name: string;
  description: string;
  visibility: ThemeVisibility;
  friendsCanEdit: boolean;
  /** Makes a repeated save of the same draft create only one theme. */
  saveRequestId: string;
}

export type SavedTheme<ContentType extends "word" | "sentence"> = Extract<
  ThemeWithOwner,
  { contentType: ContentType }
>;

export type ThemeSelection<Saved, Draft> =
  | { kind: "saved"; theme: Saved }
  | { kind: "unsaved"; draft: Draft }
  | null;

type EditableDetails = Partial<Pick<ThemeDraftDetails, "name" | "visibility" | "friendsCanEdit">>;

type RefreshedTheme = NonNullable<FunctionReturnType<typeof api.themes.getTheme>>;

/** The theme open in an editor: a saved one, or a generated draft that is not stored yet. */
export function useThemeSelection<
  Saved extends ThemeWithOwner,
  Draft extends ThemeDraftDetails,
>() {
  const [selection, setSelection] = useState<ThemeSelection<Saved, Draft>>(null);
  // The stored name, to notice a rename that has not been saved.
  const [savedName, setSavedName] = useState<string | null>(null);
  const [isUpdatingVisibility, setIsUpdatingVisibility] = useState(false);
  const [isUpdatingFriendsCanEdit, setIsUpdatingFriendsCanEdit] = useState(false);
  const updateVisibility = useMutation(api.themes.updateThemeVisibility);
  const updateFriendsCanEdit = useMutation(api.themes.updateThemeFriendsCanEdit);

  const select = useCallback((next: ThemeSelection<Saved, Draft>) => {
    setSelection(next);
    setSavedName(next?.kind === "saved" ? next.theme.name : null);
  }, []);

  const applyRefreshedTheme = useCallback((refreshed: RefreshedTheme) => {
    setSavedName(refreshed.name);
    setSelection((current) =>
      current?.kind === "saved"
        ? { kind: "saved", theme: { ...current.theme, ...refreshed } }
        : current,
    );
  }, []);

  const editDetails = useCallback((changes: EditableDetails) => {
    setSelection((current) => {
      if (!current) return current;
      return current.kind === "unsaved"
        ? { kind: "unsaved", draft: { ...current.draft, ...changes } }
        : { kind: "saved", theme: { ...current.theme, ...changes } };
    });
  }, []);

  /** Sharing is stored right away for a saved theme and with the first save for a draft. */
  const changeSharing = async (
    changes: EditableDetails,
    options: {
      setPending: (isPending: boolean) => void;
      store: (themeId: Id<"themes">) => Promise<unknown>;
      successMessage: string;
      failureMessage: string;
    },
  ) => {
    if (selection?.kind === "unsaved") editDetails(changes);
    if (selection?.kind !== "saved" || !selection.theme.isOwner) return;

    const themeId = selection.theme._id;
    options.setPending(true);
    try {
      await options.store(themeId);
      setSelection((current) =>
        current?.kind === "saved" && current.theme._id === themeId
          ? { kind: "saved", theme: { ...current.theme, ...changes } }
          : current,
      );
      toast.success(options.successMessage);
    } catch (error) {
      toast.error(getErrorMessage(error, options.failureMessage));
    } finally {
      options.setPending(false);
    }
  };

  return {
    selection,
    savedThemeId: selection?.kind === "saved" ? selection.theme._id : null,
    isRenamed: selection?.kind === "saved" && selection.theme.name !== savedName,
    select,
    applyRefreshedTheme,
    rename: (name: string) => editDetails({ name }),
    isUpdatingVisibility,
    changeVisibility: (visibility: ThemeVisibility) =>
      changeSharing(
        { visibility },
        {
          setPending: setIsUpdatingVisibility,
          store: (themeId) => updateVisibility({ themeId, visibility }),
          successMessage: `Theme is now ${visibility}`,
          failureMessage: "Failed to update visibility",
        },
      ),
    isUpdatingFriendsCanEdit,
    changeFriendsCanEdit: (friendsCanEdit: boolean) =>
      changeSharing(
        { friendsCanEdit },
        {
          setPending: setIsUpdatingFriendsCanEdit,
          store: (themeId) => updateFriendsCanEdit({ themeId, friendsCanEdit }),
          successMessage: friendsCanEdit
            ? "Friends can now edit this theme"
            : "Theme is now view-only for friends",
          failureMessage: "Failed to update edit permissions",
        },
      ),
  };
}
