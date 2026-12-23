"use client";

import { useCallback, useEffect, useState } from "react";
import { revealablePositions } from "@/lib/stringUtils";
import { tokenizeSpanishSentence } from "@/lib/themes/sentenceValidation";
import { soloItemMaxLevel } from "@/lib/soloPracticeRuntime";
import type { SessionItem } from "@/lib/sessionItems";
import type { ConfidenceLevel } from "../components/ConfidenceSlider";

interface UseSoloLearnStateParams {
  sessionItems: SessionItem[];
  /** Identifies the studied items, so state never carries over to other ones. */
  sessionSourceKey: string;
  sessionId: string;
}

/**
 * What the learner revealed and how confident they are, per study item.
 * Revealed positions are letters for words and whole words for sentences.
 */
export function useSoloLearnState({
  sessionItems,
  sessionSourceKey,
  sessionId,
}: UseSoloLearnStateParams) {
  const [revealedByItem, setRevealedByItem] = useState<Record<string, number[]>>({});
  const [isAllRevealed, setIsAllRevealed] = useState(false);
  const [confidenceByItem, setConfidenceByItem] = useState<Record<string, ConfidenceLevel>>({});
  const [isConfidenceLegendDismissed, setIsConfidenceLegendDismissed] = useState(false);

  const legendStorageKey = `soloLearnConfidenceLegendDismissed:${sessionId}:${sessionSourceKey}`;

  useEffect(() => {
    try {
      setIsConfidenceLegendDismissed(sessionStorage.getItem(legendStorageKey) === "1");
    } catch {
      // Storage can be blocked; the legend then simply shows again.
    }
  }, [legendStorageKey]);

  const dismissConfidenceLegend = useCallback(() => {
    setIsConfidenceLegendDismissed(true);
    try {
      sessionStorage.setItem(legendStorageKey, "1");
    } catch {
      // See above.
    }
  }, [legendStorageKey]);

  const getItemKey = useCallback((index: number) => `${sessionSourceKey}-${index}`, [sessionSourceKey]);

  const setConfidence = useCallback((itemKey: string, level: ConfidenceLevel) => {
    setConfidenceByItem((prev) => ({ ...prev, [itemKey]: level }));
  }, []);

  const setAllConfidence = useCallback(
    (level: ConfidenceLevel) => {
      setConfidenceByItem((prev) => ({
        ...prev,
        ...Object.fromEntries(
          sessionItems.map((item, index) => [
            getItemKey(index),
            Math.min(soloItemMaxLevel(item), level) as ConfidenceLevel,
          ])
        ),
      }));
    },
    [getItemKey, sessionItems]
  );

  const reveal = useCallback((itemKey: string, positions: number[]) => {
    setRevealedByItem((prev) => ({
      ...prev,
      [itemKey]: [...new Set([...(prev[itemKey] ?? []), ...positions])],
    }));
  }, []);

  const hide = useCallback((itemKey: string) => {
    setRevealedByItem((prev) => {
      const { [itemKey]: _hidden, ...rest } = prev;
      return rest;
    });
    setIsAllRevealed(false);
  }, []);

  const toggleRevealAll = useCallback(() => {
    setIsAllRevealed(!isAllRevealed);
    setRevealedByItem(
      isAllRevealed
        ? {}
        : Object.fromEntries(
            sessionItems.map((item, index) => [
              getItemKey(index),
              item.kind === "word"
                ? revealablePositions(item.answer)
                : tokenizeSpanishSentence(item.spanishSentence).map((_, position) => position),
            ])
          )
    );
  }, [getItemKey, isAllRevealed, sessionItems]);

  return {
    getItemKey,
    revealedByItem,
    isAllRevealed,
    reveal,
    hide,
    toggleRevealAll,
    confidenceByItem,
    setConfidence,
    setAllConfidence,
    isConfidenceLegendDismissed,
    dismissConfidenceLegend,
  };
}
