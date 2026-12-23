import { useCallback, useRef, useState, type RefObject } from "react";

/**
 * Invariant: a selection/lock is only honored for the question index it was made
 * on. The setters stamp the current index onto the value; the `getXForIndex`
 * readers return the empty value (null / false) for any other index, so a stale
 * selection is discarded the moment the server advances to the next question.
 */
export function useIndexedAnswerLock(currentIndexRef: RefObject<number | null>) {
  const [selectedAnswerRaw, setSelectedAnswerRaw] = useState<string | null>(null);
  const selectedAnswerIndexRef = useRef<number | null>(null);
  const [isLockedRaw, setIsLockedRaw] = useState(false);
  const isLockedIndexRef = useRef<number | null>(null);

  const setSelectedAnswer = useCallback((value: string | null, forIndex?: number) => {
    selectedAnswerIndexRef.current = value === null ? null : (forIndex ?? currentIndexRef.current);
    setSelectedAnswerRaw(value);
  }, [currentIndexRef]);

  const setIsLocked = useCallback((value: boolean) => {
    isLockedIndexRef.current = value ? currentIndexRef.current : null;
    setIsLockedRaw(value);
  }, [currentIndexRef]);

  const getSelectedAnswerForIndex = useCallback(
    (index: number) => (selectedAnswerIndexRef.current === index ? selectedAnswerRaw : null),
    [selectedAnswerRaw]
  );

  const getIsLockedForIndex = useCallback(
    (index: number) => (isLockedIndexRef.current === index ? isLockedRaw : false),
    [isLockedRaw]
  );

  return {
    setSelectedAnswer,
    setIsLocked,
    getSelectedAnswerForIndex,
    getIsLockedForIndex,
  };
}
