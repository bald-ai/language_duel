"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import type { Id } from "@/convex/_generated/dataModel";
import type { LearningLanguage } from "@/lib/languages";
import { buildSoloUrl, type SoloMode } from "@/lib/soloNavigation";

export function useSoloPracticeLauncher(onLaunched?: () => void) {
  const router = useRouter();

  return useCallback(
    (
      themeIds: Id<"themes">[],
      mode: SoloMode,
      durationSeconds: number | undefined,
      language: LearningLanguage
    ) => {
      if (themeIds.length === 0) return;
      const sessionId = crypto.randomUUID();
      router.push(buildSoloUrl(sessionId, mode, { themeIds, durationSeconds, language }));
      onLaunched?.();
    },
    [router, onLaunched]
  );
}
