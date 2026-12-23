import { useCallback, useEffect, useRef, useState } from "react";
import { getErrorMessage } from "@/lib/errors";
import { MAX_ADD_LANGUAGE_ITEM_COUNT } from "@/lib/generate/constants";
import type { ReferenceTranslation } from "@/lib/generate/prompts";
import { readGenerationResult } from "../lib/generationResult";

interface UseAddThemeLanguageParams<TRow> {
  /** Items still to be written in the open language. */
  missingTranslations: readonly ReferenceTranslation[];
  /** Changes with the open theme and language, so a late answer is dropped. */
  editorKey: string;
  requestRows: (
    references: ReferenceTranslation[]
  ) => Promise<{ success: boolean; data?: TRow[]; error?: string }>;
  ensureCredits: () => boolean;
  appendRows: (rows: TRow[]) => void;
}

/**
 * Drafts the open language for items that don't have it yet, a batch at a time.
 * The drafts land in the editor as unsaved rows, so they are reviewed there.
 */
export function useAddThemeLanguage<TRow>({
  missingTranslations,
  editorKey,
  requestRows,
  ensureCredits,
  appendRows,
}: UseAddThemeLanguageParams<TRow>) {
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editorKeyRef = useRef(editorKey);

  useEffect(() => {
    editorKeyRef.current = editorKey;
    setError(null);
  }, [editorKey]);

  const addNextBatch = useCallback(async () => {
    const references = missingTranslations.slice(0, MAX_ADD_LANGUAGE_ITEM_COUNT);
    if (isAdding || references.length === 0 || !ensureCredits()) return;

    setIsAdding(true);
    setError(null);
    try {
      const result = readGenerationResult(
        await requestRows(references),
        "Failed to add the language"
      );
      if (editorKeyRef.current !== editorKey) return;
      if (result.ok) appendRows(result.data);
      else setError(result.error);
    } catch (caught) {
      if (editorKeyRef.current === editorKey) {
        setError(getErrorMessage(caught, "Failed to add the language"));
      }
    } finally {
      setIsAdding(false);
    }
  }, [appendRows, editorKey, ensureCredits, isAdding, missingTranslations, requestRows]);

  return { isAdding, error, addNextBatch };
}
