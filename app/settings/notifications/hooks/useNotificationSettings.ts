"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useCallback, useMemo } from "react";
import {
  normalizeNotificationPreferences,
  type NotificationPreferences,
} from "@/lib/notificationPreferences";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/errors";

export function useNotificationSettings() {
  // On a direct page load the sign-in is still pending, and the server refuses this read until it is done.
  const currentUser = useQuery(api.users.getCurrentUser);
  const prefs = useQuery(
    api.notificationPreferences.getMyNotificationPreferences,
    currentUser ? {} : "skip"
  );
  const setPrefs = useMutation(api.notificationPreferences.updateNotificationPreferences);
  const currentPrefs: NotificationPreferences = useMemo(
    () => normalizeNotificationPreferences(prefs),
    [prefs]
  );

  const updatePrefs = useCallback(
    async (updates: Partial<NotificationPreferences>) => {
      if (!prefs) return;

      try {
        await setPrefs(updates);
      } catch (err) {
        toast.error(getErrorMessage(err, "Failed to update preferences"));
      }
    },
    [prefs, setPrefs]
  );

  return {
    prefs: currentPrefs,
    isLoading: prefs === undefined,
    updatePrefs,
  };
}
