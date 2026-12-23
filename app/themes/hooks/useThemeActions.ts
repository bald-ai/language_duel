import { useCallback, useRef, useState } from "react";
import { useMutation } from "convex/react";
import type { FunctionArgs } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { getErrorMessage } from "@/lib/errors";

export type ThemeActionResult = { ok: true } | { ok: false; error: string };

/** Runs a mutation one call at a time per key and reports the outcome instead of throwing. */
function useThemeAction(failureMessage: string, busyMessage: string) {
  const inFlightRef = useRef(new Set<string>());
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const run = useCallback(
    async (key: string, action: () => Promise<unknown>): Promise<ThemeActionResult> => {
      const inFlight = inFlightRef.current;
      if (inFlight.has(key)) return { ok: false, error: busyMessage };
      inFlight.add(key);
      setPendingKey(key);
      try {
        await action();
        return { ok: true };
      } catch (error) {
        return { ok: false, error: getErrorMessage(error, failureMessage) };
      } finally {
        inFlight.delete(key);
        setPendingKey((current) => (current === key ? null : current));
      }
    },
    [busyMessage, failureMessage],
  );

  return { pendingKey, run };
}

/** Saves, deletes and duplicates themes. */
export function useThemeActions() {
  const createTheme = useMutation(api.themes.createTheme);
  const updateTheme = useMutation(api.themes.updateTheme);
  const deleteTheme = useMutation(api.themes.deleteTheme);
  const duplicateTheme = useMutation(api.themes.duplicateTheme);

  const creation = useThemeAction("Failed to create theme", "Already creating");
  const saving = useThemeAction("Failed to save theme", "Already saving");
  const { run: runDeletion, pendingKey: deletingKey } = useThemeAction(
    "Failed to delete theme",
    "Already deleting",
  );
  const { run: runDuplication, pendingKey: duplicatingKey } = useThemeAction(
    "Failed to duplicate theme",
    "Already duplicating",
  );

  return {
    isSaving: creation.pendingKey !== null || saving.pendingKey !== null,
    deletingThemeId: deletingKey as Id<"themes"> | null,
    duplicatingThemeId: duplicatingKey as Id<"themes"> | null,
    create: (theme: FunctionArgs<typeof api.themes.createTheme>) =>
      creation.run("create", () => createTheme(theme)),
    update: (theme: FunctionArgs<typeof api.themes.updateTheme>) =>
      saving.run("update", () => updateTheme(theme)),
    remove: useCallback(
      (themeId: Id<"themes">) => runDeletion(themeId, () => deleteTheme({ themeId })),
      [deleteTheme, runDeletion],
    ),
    duplicate: useCallback(
      (themeId: Id<"themes">) => runDuplication(themeId, () => duplicateTheme({ themeId })),
      [duplicateTheme, runDuplication],
    ),
  };
}
