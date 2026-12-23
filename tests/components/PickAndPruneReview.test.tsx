import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PickAndPruneReview } from "@/app/themes/components/PickAndPruneReview";

const activeItems = [
  { index: 0, english: "dog", spanish: "perro" },
  { index: 2, english: "bird", spanish: "pájaro" },
];
const removedItems = [{ index: 1, english: "cat", spanish: "gato" }];

function renderReview(overrides: Partial<ComponentProps<typeof PickAndPruneReview>> = {}) {
  const props: ComponentProps<typeof PickAndPruneReview> = {
    contentType: "word",
    reviewKind: "new-theme",
    activeItems,
    removedItems,
    removedOpen: false,
    onRemovedOpenChange: vi.fn(),
    onRemove: vi.fn(),
    onRestore: vi.fn(),
    onContinue: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
  render(<PickAndPruneReview {...props} />);
  return props;
}

describe.each([
  ["word", "theme-pick-prune", "No words selected. Restore at least one word to continue."],
  ["sentence", "theme-sentence-pick-prune", "No sentences selected. Restore at least one to continue."],
] as const)("%s review", (contentType, testIdBase, emptyMessage) => {
  it("lists the kept items with counts and passes on every action", () => {
    const props = renderReview({ contentType });
    expect(screen.getByTestId(`${testIdBase}-active-count`)).toHaveTextContent("Active: 2");
    expect(screen.getByTestId(`${testIdBase}-removed-count`)).toHaveTextContent("Removed: 1");
    expect(screen.getByTestId(`${testIdBase}-active-row-0`)).toHaveTextContent("1dogperro");
    expect(screen.getByTestId(`${testIdBase}-active-row-1`)).toHaveTextContent("3birdpájaro");
    expect(screen.queryByTestId(`${testIdBase}-removed-row-0`)).toBeNull();

    fireEvent.click(screen.getByTestId(`${testIdBase}-remove-2`));
    expect(props.onRemove).toHaveBeenCalledExactlyOnceWith(2);
    fireEvent.click(screen.getByTestId(`${testIdBase}-removed-toggle`));
    expect(props.onRemovedOpenChange).toHaveBeenCalledExactlyOnceWith(true);
    fireEvent.click(screen.getByTestId(`${testIdBase}-review-submit`));
    expect(props.onContinue).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByTestId(`${testIdBase}-cancel`));
    expect(props.onCancel).toHaveBeenCalledOnce();
  });

  it("restores from the opened removed list", () => {
    const props = renderReview({ contentType, removedOpen: true });
    expect(screen.getByTestId(`${testIdBase}-removed-row-0`)).toHaveTextContent("cat");
    fireEvent.click(screen.getByTestId(`${testIdBase}-restore-1`));
    expect(props.onRestore).toHaveBeenCalledExactlyOnceWith(1);
  });

  it.each([
    ["new-theme", activeItems, `Continue with 2 ${contentType}s`],
    ["new-theme", activeItems.slice(0, 1), `Continue with 1 ${contentType}`],
    ["existing-theme", activeItems, `Add 2 ${contentType}s`],
    ["existing-theme", activeItems.slice(0, 1), `Add 1 ${contentType}`],
  ] as const)("names what continuing a %s review does (%#)", (reviewKind, items, label) => {
    renderReview({ contentType, reviewKind, activeItems: [...items] });
    expect(screen.getByTestId(`${testIdBase}-review-submit`).textContent).toBe(label);
  });

  it("cannot continue with nothing kept", () => {
    renderReview({ contentType, activeItems: [] });
    expect(screen.getByTestId(`${testIdBase}-review-submit`)).toBeDisabled();
    expect(screen.getByText(emptyMessage)).toBeInTheDocument();
  });
});
