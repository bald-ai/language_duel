"use client";

import { useEffect, useRef } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useUser } from "@clerk/nextjs";

/** Creates the signed-in Clerk user's app record if it does not exist yet. */
export function useSyncUser() {
  const { user } = useUser();
  const syncUser = useMutation(api.users.syncUser);
  const syncedClerkIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user || syncedClerkIdRef.current === user.id) return;

    syncedClerkIdRef.current = user.id;
    syncUser({ clerkId: user.id }).catch((error) => {
      // Forget the attempt so the next Clerk profile refresh retries it.
      syncedClerkIdRef.current = null;
      console.error("Failed to sync user:", error);
    });
  }, [user, syncUser]);
}
