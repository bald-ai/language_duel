"use client";

import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import {
  getThemeActionButtonStyle,
  getThemeModalPanelStyle,
  getThemeOutlineButtonStyle,
  themeActionButtonClassName,
  themeOutlineButtonClassName,
} from "./themeStyles";
import { getActiveListStyles, getRemovedListStyles } from "./pickAndPruneReviewStyles";

export interface PickAndPruneReviewItem {
  /** Position in the generated batch, which also identifies the item. */
  index: number;
  english: string;
  spanish: string;
}

interface PickAndPruneReviewProps {
  contentType: "word" | "sentence";
  reviewKind: "new-theme" | "existing-theme";
  activeItems: PickAndPruneReviewItem[];
  removedItems: PickAndPruneReviewItem[];
  removedOpen: boolean;
  onRemovedOpenChange: (open: boolean) => void;
  onRemove: (index: number) => void;
  onRestore: (index: number) => void;
  onContinue: () => void;
  onCancel: () => void;
}

const COPY = {
  word: {
    title: "Review Generated Words",
    emptyMessage: "No words selected. Restore at least one word to continue.",
    dataTestIdBase: "theme-pick-prune",
  },
  sentence: {
    title: "Review Generated Sentences",
    emptyMessage: "No sentences selected. Restore at least one to continue.",
    dataTestIdBase: "theme-sentence-pick-prune",
  },
};

/** Quick keep-or-drop pass over freshly generated items, before they reach the editor. */
export function PickAndPruneReview({
  contentType,
  reviewKind,
  activeItems,
  removedItems,
  removedOpen,
  onRemovedOpenChange,
  onRemove,
  onRestore,
  onContinue,
  onCancel,
}: PickAndPruneReviewProps) {
  const colors = useAppearanceColors();
  const activeStyles = getActiveListStyles(colors);
  const removedStyles = getRemovedListStyles(colors);
  const { title, emptyMessage, dataTestIdBase } = COPY[contentType];
  const activeCount = activeItems.length;
  const removedCount = removedItems.length;
  const activeLabel = `${activeCount} ${contentType}${activeCount === 1 ? "" : "s"}`;

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col" data-testid={`${dataTestIdBase}-review`}>
      <div
        className="w-full max-w-md mx-auto flex-1 min-h-0 rounded-3xl border-2 p-4 flex flex-col gap-3"
        style={getThemeModalPanelStyle(colors)}
      >
        <header className="text-center shrink-0">
          <p
            className="text-[11px] font-bold uppercase tracking-[0.22em]"
            style={{ color: colors.cta.light }}
          >
            Pick & Prune
          </p>
          <h1 className="title-font text-lg font-bold mt-0.5" style={{ color: colors.text.DEFAULT }}>
            {title}
          </h1>
          <div className="mt-1.5 flex justify-center gap-2 text-[11px]">
            <span
              className="rounded-full border px-2.5 py-0.5 font-semibold"
              style={activeStyles.pill}
              data-testid={`${dataTestIdBase}-active-count`}
            >
              Active: {activeCount}
            </span>
            <span
              className="rounded-full border px-2.5 py-0.5 font-semibold"
              style={removedStyles.pill}
              data-testid={`${dataTestIdBase}-removed-count`}
            >
              Removed: {removedCount}
            </span>
          </div>
        </header>

        <section
          className="flex-1 min-h-0 rounded-2xl border-2 p-2.5 flex flex-col"
          style={activeStyles.panel}
        >
          <h2
            className="text-[11px] font-bold uppercase tracking-[0.18em] px-1 pb-1.5 shrink-0"
            style={{ color: colors.primary.dark }}
          >
            Active ({activeCount})
          </h2>
          <div className="flex-1 min-h-0 space-y-1 overflow-y-auto pr-1">
            {activeItems.map((item, row) => (
              <ReviewRow
                key={item.index}
                item={item}
                contentType={contentType}
                styles={activeStyles}
                actionLabel="Remove"
                onAction={() => onRemove(item.index)}
                dataTestId={`${dataTestIdBase}-active-row-${row}`}
                actionTestId={`${dataTestIdBase}-remove-${item.index}`}
              />
            ))}
            {activeCount === 0 && (
              <p className="text-xs text-center py-3" style={{ color: colors.text.muted }}>
                {emptyMessage}
              </p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border-2 shrink-0" style={removedStyles.panel}>
          <button
            type="button"
            className="w-full flex items-center justify-between text-left text-[11px] font-bold uppercase tracking-[0.18em] px-3 py-2"
            style={{ color: colors.status.danger.light }}
            onClick={() => onRemovedOpenChange(!removedOpen)}
            data-testid={`${dataTestIdBase}-removed-toggle`}
          >
            <span>Removed ({removedCount})</span>
            <span aria-hidden className="text-lg leading-none">
              {removedOpen ? "▴" : "▾"}
            </span>
          </button>

          {removedOpen && (
            <div className="px-2.5 pb-2.5 space-y-1 max-h-40 overflow-y-auto">
              {removedItems.map((item, row) => (
                <ReviewRow
                  key={item.index}
                  item={item}
                  contentType={contentType}
                  styles={removedStyles}
                  actionLabel="Restore"
                  onAction={() => onRestore(item.index)}
                  dataTestId={`${dataTestIdBase}-removed-row-${row}`}
                  actionTestId={`${dataTestIdBase}-restore-${item.index}`}
                />
              ))}
              {removedCount === 0 && (
                <p className="text-xs text-center py-2" style={{ color: colors.text.muted }}>
                  Removed {contentType}s will appear here.
                </p>
              )}
            </div>
          )}
        </section>

        <footer className="flex gap-3 shrink-0">
          <button
            type="button"
            onClick={onContinue}
            disabled={activeCount === 0}
            className={themeActionButtonClassName}
            style={getThemeActionButtonStyle("cta", colors)}
            data-testid={`${dataTestIdBase}-review-submit`}
          >
            {reviewKind === "existing-theme" ? `Add ${activeLabel}` : `Continue with ${activeLabel}`}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className={themeOutlineButtonClassName}
            style={getThemeOutlineButtonStyle(colors)}
            data-testid={`${dataTestIdBase}-cancel`}
          >
            Cancel
          </button>
        </footer>
      </div>
    </div>
  );
}

function ReviewRow({
  item,
  contentType,
  styles,
  actionLabel,
  onAction,
  dataTestId,
  actionTestId,
}: {
  item: PickAndPruneReviewItem;
  contentType: "word" | "sentence";
  styles: ReturnType<typeof getActiveListStyles>;
  actionLabel: "Remove" | "Restore";
  onAction: () => void;
  dataTestId: string;
  actionTestId: string;
}) {
  const colors = useAppearanceColors();
  // Words fit side by side; sentences need the full width, one above the other.
  const isWord = contentType === "word";

  return (
    <article
      className={`grid ${
        isWord
          ? "grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1fr)_auto] text-base"
          : "grid-cols-[1.5rem_minmax(0,1fr)_auto] text-sm"
      } items-center gap-2 rounded-lg border px-1.5 py-[7px] transition hover:brightness-105`}
      style={styles.row}
      data-testid={dataTestId}
    >
      <span
        className="h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-bold"
        style={styles.badge}
      >
        {item.index + 1}
      </span>
      <div className={isWord ? "contents" : "min-w-0"}>
        <p className="truncate font-semibold" style={{ color: colors.text.DEFAULT }}>
          {item.english}
        </p>
        <p
          className={`truncate italic ${isWord ? "text-right" : ""}`}
          style={{ color: colors.text.muted }}
        >
          {item.spanish}
        </p>
      </div>
      <button
        type="button"
        onClick={onAction}
        className="rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider transition hover:brightness-110"
        style={styles.action}
        data-testid={actionTestId}
        aria-label={`${actionLabel} ${item.english}`}
      >
        {actionLabel}
      </button>
    </article>
  );
}
