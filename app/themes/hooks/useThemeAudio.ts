import { useCallback, useEffect, useRef, useState } from "react";
import { useAction, useConvex } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useTTS } from "@/hooks/useTTS";
import { getErrorMessage } from "@/lib/errors";

interface ThemeAudioParams {
  /** Null while the open theme is a draft that is not stored yet. */
  themeId: Id<"themes"> | null;
  canGenerate: boolean;
  hasUnsavedChanges: boolean;
  itemLabel: "words" | "sentences";
  /** Receives the stored theme after its audio was generated. */
  onRefreshed: (theme: NonNullable<FunctionReturnType<typeof api.themes.getTheme>>) => void;
}

/**
 * Generates the audio of a theme's items and plays it. A generation answer only
 * counts for the theme and edit state that started it.
 */
export function useThemeAudio({
  themeId,
  canGenerate,
  hasUnsavedChanges,
  itemLabel,
  onRefreshed,
}: ThemeAudioParams) {
  const convex = useConvex();
  const generateThemeTTS = useAction(api.themes.generateThemeTTS);
  const { playTTS, playingWordKey } = useTTS();
  const [isGeneratingTTS, setIsGeneratingTTS] = useState(false);
  const pendingRef = useRef(false);
  const contextRef = useRef(0);
  useEffect(() => () => { contextRef.current += 1; }, [themeId, hasUnsavedChanges, canGenerate]);

  const generateTTS = async () => {
    if (!canGenerate || pendingRef.current) return;
    if (!themeId) {
      toast.error("Save the theme first before generating TTS");
      return;
    }
    if (hasUnsavedChanges) {
      toast.error("Save your theme changes first, then generate TTS");
      return;
    }
    const context = contextRef.current;
    pendingRef.current = true;
    setIsGeneratingTTS(true);
    try {
      const result = await generateThemeTTS({ themeId });
      if (contextRef.current !== context) return;
      const refreshed = await convex.query(api.themes.getTheme, { themeId });
      if (contextRef.current !== context) return;
      if (refreshed) onRefreshed(refreshed);
      if (result.alreadyUpToDate) {
        toast.success("TTS is already up to date");
      } else if (result.failed > 0 || result.skippedStale > 0 || result.skippedForCredits > 0) {
        toast.warning(`TTS generated with issues. Applied ${result.applied}/${result.totalMissing}.`);
      } else {
        toast.success(`Generated TTS for ${result.applied} ${itemLabel}`);
      }
    } catch (error) {
      if (contextRef.current === context) {
        toast.error(getErrorMessage(error, "Failed to generate TTS"));
      }
    } finally {
      pendingRef.current = false;
      setIsGeneratingTTS(false);
    }
  };

  const playItem = useCallback(
    (index: number, text: string, storageId?: Id<"_storage">) => {
      if (!text) return;
      void playTTS(String(index), text, { storageId, themeId: themeId ?? undefined });
    },
    [playTTS, themeId],
  );

  return {
    isGeneratingTTS,
    generateTTS,
    playItem,
    playingIndex: playingWordKey === null ? null : Number(playingWordKey),
  };
}
