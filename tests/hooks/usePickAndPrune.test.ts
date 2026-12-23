import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { usePickAndPrune } from "@/app/themes/hooks/usePickAndPrune";

function startReview() {
  const hook = renderHook(() => usePickAndPrune<string, { kind: "new-theme" }>());
  act(() => hook.result.current.start({ kind: "new-theme" }, ["dog", "cat", "bird"]));
  return hook;
}
const contents = (items: { content: string }[]) => items.map((item) => item.content);

it("moves items between the kept and removed lists in generation order", () => {
  const { result } = startReview();
  expect(result.current.draft).toEqual({ kind: "new-theme" });
  expect(contents(result.current.activeItems)).toEqual(["dog", "cat", "bird"]);
  expect(result.current.removedItems).toEqual([]);

  act(() => { result.current.remove(2); result.current.remove(1); });
  expect(contents(result.current.activeItems)).toEqual(["dog"]);
  expect(contents(result.current.removedItems)).toEqual(["cat", "bird"]);

  act(() => result.current.restore(1));
  expect(contents(result.current.activeItems)).toEqual(["dog", "cat"]);
  expect(contents(result.current.removedItems)).toEqual(["bird"]);
});

it("forgets removals, the open list and the discard question when it ends or restarts", () => {
  const { result } = startReview();
  act(() => { result.current.remove(0); result.current.setRemovedOpen(true); result.current.requestDiscard(); });
  expect(result.current).toMatchObject({ removedOpen: true, showDiscardConfirm: true });
  act(() => result.current.cancelDiscard());
  expect(result.current.showDiscardConfirm).toBe(false);

  act(() => { result.current.requestDiscard(); result.current.clear(); });
  expect(result.current).toMatchObject({
    draft: null, activeItems: [], removedItems: [], removedOpen: false, showDiscardConfirm: false,
  });

  act(() => result.current.start({ kind: "new-theme" }, ["fish"]));
  expect(contents(result.current.activeItems)).toEqual(["fish"]);
});
