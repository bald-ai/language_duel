"use client";

import { useEffect } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";

const PRESENCE_UPDATE_INTERVAL_MS = 30_000;

/** Keeps the signed-in user marked as online. Mounted once, by the root layout. */
export function usePresence() {
  const updatePresence = useMutation(api.users.updatePresence);

  useEffect(() => {
    let isUpdating = false;
    const update = async () => {
      if (isUpdating) return;
      isUpdating = true;
      try {
        await updatePresence();
      } catch (error) {
        // Presence is not critical; the next update retries.
        console.debug("Failed to update presence:", error);
      } finally {
        isUpdating = false;
      }
    };
    const updateWhenVisible = () => {
      if (document.visibilityState === "visible") void update();
    };

    void update();
    const interval = setInterval(update, PRESENCE_UPDATE_INTERVAL_MS);
    document.addEventListener("visibilitychange", updateWhenVisible);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", updateWhenVisible);
    };
  }, [updatePresence]);
}
