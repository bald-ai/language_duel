"use client";

import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { SpeakerIcon } from "@/app/components/icons";
import { useTTS } from "@/hooks/useTTS";
import { getListenButtonStyle } from "@/lib/sentenceGameplay/listenButton";
import type { ViewerSafeSentenceSessionItem } from "../hooks/duelSessionTypes";

interface SentenceListenButtonProps {
  /** Identifies the clip, so the same button cannot start it twice. */
  audioKey: string;
  spanishSentence: string;
  sessionItem: ViewerSafeSentenceSessionItem;
  dataTestId: string;
  className?: string;
}

/** Plays a revealed sentence. Renders nothing when the sentence has no saved audio. */
export function SentenceListenButton({
  audioKey,
  spanishSentence,
  sessionItem,
  dataTestId,
  className = "",
}: SentenceListenButtonProps) {
  const colors = useAppearanceColors();
  const { isPlaying, playTTS } = useTTS();
  const { ttsStorageId, themeId } = sessionItem;
  if (!ttsStorageId) return null;

  return (
    <button
      type="button"
      onClick={() => void playTTS(audioKey, spanishSentence, { storageId: ttsStorageId, themeId })}
      disabled={isPlaying}
      className={`inline-flex items-center gap-2 rounded-xl border-2 px-5 py-2 text-sm font-bold shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70 ${className}`}
      style={getListenButtonStyle(colors, isPlaying)}
      data-testid={dataTestId}
    >
      <SpeakerIcon className="h-4 w-4" />
      <span>{isPlaying ? "Playing..." : "Listen"}</span>
    </button>
  );
}
