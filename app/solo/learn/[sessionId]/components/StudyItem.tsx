"use client";

import { memo } from "react";
import { soloItemMaxLevel } from "@/lib/soloPracticeRuntime";
import type { SessionItem } from "@/lib/sessionItems";
import type { ConfidenceLevel } from "./ConfidenceSlider";
import { SentenceStudyCard } from "./SentenceStudyCard";
import { WordCard } from "./WordCard";

const NOTHING_REVEALED: number[] = [];

interface StudyItemProps {
  item: SessionItem;
  index: number;
  itemKey: string;
  confidence?: ConfidenceLevel;
  revealedPositions?: number[];
  playingItemIndex: number | null;
  showThemeLabel: boolean;
  setConfidence: (itemKey: string, level: ConfidenceLevel) => void;
  reveal: (itemKey: string, positions: number[]) => void;
  hide: (itemKey: string) => void;
  playItem: (index: number, item: SessionItem) => void;
}

/** One entry of the study list. Memoized: the running timer re-renders the list every second. */
export const StudyItem = memo(function StudyItem({
  item,
  index,
  itemKey,
  confidence = 0,
  revealedPositions = NOTHING_REVEALED,
  playingItemIndex,
  showThemeLabel,
  setConfidence,
  reveal,
  hide,
  playItem,
}: StudyItemProps) {
  const cardProps = {
    position: index + 1,
    confidence,
    maxConfidenceLevel: soloItemMaxLevel(item),
    onConfidenceChange: (level: ConfidenceLevel) => setConfidence(itemKey, level),
    revealedPositions,
    onReveal: (positions: number[]) => reveal(itemKey, positions),
    onHide: () => hide(itemKey),
    isTTSPlaying: playingItemIndex === index,
    isTTSDisabled: playingItemIndex !== null,
    onPlayTTS: () => playItem(index, item),
    dataTestIdBase: `solo-learn-${item.kind}-${index}`,
  };

  return item.kind === "word" ? (
    <WordCard {...cardProps} word={item} />
  ) : (
    <SentenceStudyCard {...cardProps} sentence={item} showThemeLabel={showThemeLabel} />
  );
});
