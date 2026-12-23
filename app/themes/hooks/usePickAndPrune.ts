import { useMemo, useState } from "react";

export interface ReviewItem<Content> {
  /** Position in the generated batch, which also identifies the item. */
  index: number;
  content: Content;
}

interface Review<Content, Draft> {
  draft: Draft;
  items: ReviewItem<Content>[];
  removedIndexes: ReadonlySet<number>;
}

/**
 * Lets the user drop generated items before keeping the rest. `draft` describes
 * what the kept items are for; both lists stay in generation order.
 */
export function usePickAndPrune<Content, Draft>() {
  const [review, setReview] = useState<Review<Content, Draft> | null>(null);
  const [removedOpen, setRemovedOpen] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const show = (next: Review<Content, Draft> | null) => {
    setReview(next);
    setRemovedOpen(false);
    setShowDiscardConfirm(false);
  };

  const setRemoved = (index: number, isRemoved: boolean) => {
    setReview((current) => {
      if (!current) return current;
      const removedIndexes = new Set(current.removedIndexes);
      if (isRemoved) removedIndexes.add(index);
      else removedIndexes.delete(index);
      return { ...current, removedIndexes };
    });
  };

  const { activeItems, removedItems } = useMemo(() => {
    const items = review?.items ?? [];
    return {
      activeItems: items.filter((item) => !review?.removedIndexes.has(item.index)),
      removedItems: items.filter((item) => review?.removedIndexes.has(item.index)),
    };
  }, [review]);

  return {
    draft: review?.draft ?? null,
    activeItems,
    removedItems,
    removedOpen,
    setRemovedOpen,
    showDiscardConfirm,
    start: (draft: Draft, contents: Content[]) =>
      show({
        draft,
        items: contents.map((content, index) => ({ index, content })),
        removedIndexes: new Set(),
      }),
    remove: (index: number) => setRemoved(index, true),
    restore: (index: number) => setRemoved(index, false),
    requestDiscard: () => setShowDiscardConfirm(true),
    cancelDiscard: () => setShowDiscardConfirm(false),
    clear: () => show(null),
  };
}
