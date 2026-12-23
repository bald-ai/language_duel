"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { useConvex, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { toast } from "sonner";
import { getResponseErrorMessage } from "@/lib/api/errors";
import { normalizePlainErrorMessage } from "@/lib/userFacingErrors";
import { stripIrr } from "@/lib/stringUtils";
import { DEFAULT_TTS_PROVIDER } from "@/lib/tts/providers";

const MAX_CACHED_CLIPS = 25;

type TtsPlaybackOptions = {
  storageId?: Id<"_storage"> | string;
  themeId?: Id<"themes"> | string;
};

/** Clip URLs by cache key, least recently used first. */
type ClipCache = Map<string, string>;

/**
 * Plays one Spanish clip at a time: the saved recording when there is one,
 * otherwise live generated audio. The latest request wins, so a slow clip never
 * starts over a newer one or after the page was left.
 */
export function useTTS() {
  const [playingWordKey, setPlayingWordKey] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cacheRef = useRef<ClipCache>(new Map());
  const latestRequestRef = useRef(0);
  const isMountedRef = useRef(false);
  const convex = useConvex();
  const provider = useQuery(api.users.getCurrentUser)?.ttsProvider ?? DEFAULT_TTS_PROVIDER;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      latestRequestRef.current += 1;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
      }
    };
  }, []);

  // Clips belong to one provider's voice, so a switch starts a new cache.
  useEffect(() => {
    const cache = cacheRef.current;
    return () => clearClips(cache);
  }, [provider]);

  const playTTS = useCallback(
    async (wordKey: string, text: string, options?: TtsPlaybackOptions) => {
      if (!text || playingWordKey === wordKey) return;

      latestRequestRef.current += 1;
      const request = latestRequestRef.current;
      const isLatest = () => latestRequestRef.current === request;
      const finish = () => {
        if (isLatest()) setPlayingWordKey(null);
      };
      setPlayingWordKey(wordKey);

      try {
        const cleanText = stripIrr(text);
        const cacheKey = options?.storageId
          ? `storage:${options.storageId}`
          : `live:${provider}:${cleanText}`;
        const url = rememberClip(
          cacheRef.current,
          cacheKey,
          cacheRef.current.get(cacheKey) ??
            (await loadStoredClip(convex, options)) ??
            (await generateClip(cleanText))
        );
        if (!isMountedRef.current) clearClips(cacheRef.current);
        if (!isLatest()) return;

        audioRef.current?.pause();
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = finish;
        audio.onerror = finish;
        await audio.play();
      } catch (error) {
        if (!isLatest()) return;
        toast.error(
          error instanceof Error
            ? normalizePlainErrorMessage(error.message, "Audio could not be played")
            : "Audio could not be played. Please try again."
        );
        finish();
      }
    },
    [convex, playingWordKey, provider]
  );

  return {
    playingWordKey,
    isPlaying: playingWordKey !== null,
    playTTS,
  };
}

/** Marks the clip as most recently used and returns the URL to play. */
function rememberClip(cache: ClipCache, key: string, loadedUrl: string): string {
  // Two overlapping requests can load the same clip; keep the first.
  const url = cache.get(key) ?? loadedUrl;
  if (url !== loadedUrl) releaseClip(loadedUrl);
  cache.delete(key);
  cache.set(key, url);
  if (cache.size > MAX_CACHED_CLIPS) {
    const [oldestKey, oldestUrl] = cache.entries().next().value!;
    cache.delete(oldestKey);
    releaseClip(oldestUrl);
  }
  return url;
}

function clearClips(cache: ClipCache) {
  cache.forEach(releaseClip);
  cache.clear();
}

/** Generated clips are held in browser memory until released; saved ones are plain web URLs. */
function releaseClip(url: string) {
  if (url.startsWith("blob:")) URL.revokeObjectURL(url);
}

async function loadStoredClip(
  convex: ReturnType<typeof useConvex>,
  options?: TtsPlaybackOptions
): Promise<string | null> {
  if (!options?.storageId || !options.themeId) return null;
  try {
    return await convex.query(api.themes.getTtsStorageUrl, {
      storageId: options.storageId as Id<"_storage">,
      themeId: options.themeId as Id<"themes">,
    });
  } catch {
    // An unavailable recording falls back to live generation.
    return null;
  }
}

async function generateClip(text: string): Promise<string> {
  const response = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });

  if (!response.ok) {
    throw new Error(
      await getResponseErrorMessage(response, "Audio could not be played. Please try again.")
    );
  }

  return URL.createObjectURL(await response.blob());
}
