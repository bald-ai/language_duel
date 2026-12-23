"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { useConvex, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { toast } from "sonner";
import { getResponseErrorMessage } from "@/lib/api/errors";
import { normalizePlainErrorMessage } from "@/lib/userFacingErrors";
import { stripAnswerMarker } from "@/lib/stringUtils";
import { DEFAULT_TTS_PROVIDER, type TtsProvider } from "@/lib/tts/providers";

/**
 * Hook for Text-to-Speech audio playback with caching.
 * Provides a simple API to play TTS for any text.
 * Cache keys include the provider to avoid stale audio after provider switch.
 */
export function useTTS() {
  const [playingWordKey, setPlayingWordKey] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // revokeOnCleanup is true only for live blobs we created via URL.createObjectURL
  // (we own them, so revoke on eviction/unmount); false for Convex storage URLs,
  // which are remote, never object-URLs, and must not be revoked.
  const cacheRef = useRef<
    Map<string, { url: string; revokeOnCleanup: boolean }>
  >(new Map());
  const prevProviderRef = useRef<TtsProvider | null>(null);
  const maxCacheSize = 25;
  const convex = useConvex();

  // Get the current user's TTS provider preference
  const currentUser = useQuery(api.users.getCurrentUser);
  const provider: TtsProvider =
    currentUser?.ttsProvider ?? DEFAULT_TTS_PROVIDER;

  // Clear cache when provider changes to avoid stale audio
  useEffect(() => {
    if (
      prevProviderRef.current !== null &&
      prevProviderRef.current !== provider
    ) {
      // Provider changed - clear entire cache
      for (const entry of cacheRef.current.values()) {
        if (entry.revokeOnCleanup) {
          URL.revokeObjectURL(entry.url);
        }
      }
      cacheRef.current.clear();
    }
    prevProviderRef.current = provider;
  }, [provider]);

  const trimCache = useCallback(() => {
    while (cacheRef.current.size > maxCacheSize) {
      const [oldestKey, oldestUrl] =
        cacheRef.current.entries().next().value ?? [];

      if (!oldestKey || !oldestUrl) {
        break;
      }

      cacheRef.current.delete(oldestKey);
      if (oldestUrl.revokeOnCleanup) {
        URL.revokeObjectURL(oldestUrl.url);
      }
    }
  }, [maxCacheSize]);

  const playTTS = useCallback(
    async (wordKey: string, text: string, options?: TtsPlaybackOptions) => {
      if (!text || playingWordKey === wordKey) return;

      setPlayingWordKey(wordKey);

      const cleanText = stripAnswerMarker(text);
      const cacheKey = ttsCacheKey(cleanText, provider, options);

      try {
        const cacheEntry = await resolveAudioEntry(
          cacheRef.current,
          cacheKey,
          cleanText,
          convex,
          trimCache,
          options,
        );

        if (audioRef.current) {
          audioRef.current.pause();
        }

        const audio = new Audio(cacheEntry.url);
        audioRef.current = audio;

        audio.onended = () => {
          setPlayingWordKey(null);
        };

        audio.onerror = () => {
          setPlayingWordKey(null);
        };

        await audio.play();
      } catch (error) {
        const message =
          error instanceof Error
            ? normalizePlainErrorMessage(
                error.message,
                "Audio could not be played",
              )
            : "Audio could not be played. Please try again.";
        toast.error(message);
        setPlayingWordKey(null);
      }
    },
    [convex, playingWordKey, provider, trimCache],
  );

  const isPlaying = playingWordKey !== null;

  useEffect(() => {
    const cache = cacheRef.current;

    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
      }

      for (const entry of cache.values()) {
        if (entry.revokeOnCleanup) {
          URL.revokeObjectURL(entry.url);
        }
      }

      cache.clear();
    };
  }, []);

  return {
    playingWordKey,
    isPlaying,
    playTTS,
  };
}

type TtsPlaybackOptions = {
  storageId?: Id<"_storage"> | string;
  themeId?: Id<"themes"> | string;
};
type AudioCacheEntry = { url: string; revokeOnCleanup: boolean };

function ttsCacheKey(
  cleanText: string,
  provider: TtsProvider,
  options?: TtsPlaybackOptions,
): string {
  const storageCacheKey = options?.storageId
    ? `storage:${options.storageId}`
    : null;
  const liveCacheKey = `live:${provider}:${cleanText}`;
  const cacheKey = storageCacheKey ?? liveCacheKey;
  return cacheKey;
}

async function resolveAudioEntry(
  cache: Map<string, AudioCacheEntry>,
  cacheKey: string,
  cleanText: string,
  convex: ReturnType<typeof useConvex>,
  trimCache: () => void,
  options?: TtsPlaybackOptions,
): Promise<AudioCacheEntry> {
  let cacheEntry = cache.get(cacheKey);

  if (!cacheEntry && hasStoredAudioOptions(options)) {
    cacheEntry = await loadStoredAudio(convex, options);
    if (cacheEntry) cache.set(cacheKey, cacheEntry);
  }

  if (!cacheEntry) {
    cacheEntry = await generateAudio(cleanText);
    cache.set(cacheKey, cacheEntry);
    trimCache();
  } else {
    // Move to end for LRU behavior
    cache.delete(cacheKey);
    cache.set(cacheKey, cacheEntry);
  }

  return cacheEntry;
}

async function loadStoredAudio(
  convex: ReturnType<typeof useConvex>,
  options: TtsPlaybackOptions,
): Promise<AudioCacheEntry | undefined> {
  try {
    const storageUrl = await convex.query(api.themes.getTtsStorageUrl, {
      storageId: options.storageId as Id<"_storage">,
      themeId: options.themeId as Id<"themes">,
    });
    if (storageUrl) return { url: storageUrl, revokeOnCleanup: false };
  } catch {
    // Storage access can degrade to live generation if the saved clip is unavailable.
  }
}

async function generateAudio(cleanText: string): Promise<AudioCacheEntry> {
  const response = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: cleanText }),
  });

  if (!response.ok) {
    const message = await getResponseErrorMessage(
      response,
      "Audio could not be played. Please try again.",
    );
    throw new Error(message);
  }

  const audioBlob = await response.blob();
  const liveAudioUrl = URL.createObjectURL(audioBlob);
  return { url: liveAudioUrl, revokeOnCleanup: true };
}

function hasStoredAudioOptions(
  options?: TtsPlaybackOptions,
): options is Required<TtsPlaybackOptions> {
  return Boolean(options?.storageId && options.themeId);
}
