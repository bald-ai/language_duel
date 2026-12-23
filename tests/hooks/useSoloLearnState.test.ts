import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import type { SessionItem } from "@/lib/sessionItems";
import { useSoloLearnState } from "@/app/solo/learn/[sessionId]/hooks/useSoloLearnState";
const sessionItems: SessionItem[] = [
  { kind: "word", word: "cat", answer: "gato", wrongAnswers: ["perro"], themeId: "theme" as Id<"themes">, themeName: "Basics" },
  { kind: "sentence", englishPrompt: "I eat", spanishSentence: "Yo como", wordMeanings: ["I", "eat"], freeWordPositions: [], distractors: ["bebo"], themeId: "theme" as Id<"themes">, themeName: "Basics" },
];
const params = { sessionItems, sessionSourceKey: "source", sessionId: "session" };
beforeEach(() => sessionStorage.clear());

it("reveals each position once and hides one item without losing another reveal", () => {
  const { result } = renderHook(() => useSoloLearnState(params));
  act(() => result.current.reveal("source-0", [1]));
  act(() => result.current.reveal("source-0", [1]));
  expect(result.current.revealedByItem["source-0"]).toEqual([1]);
  act(() => result.current.reveal("source-0", [3]));
  expect(result.current.revealedByItem["source-0"]).toEqual([1, 3]);
  act(() => result.current.reveal("source-1", [0, 1]));
  act(() => result.current.hide("source-0"));
  expect(result.current.revealedByItem).toEqual({ "source-1": [0, 1] });
});

it("reveals letters for words and tokens for sentences, then hides the whole deck", () => {
  const { result } = renderHook(() => useSoloLearnState(params));
  act(() => result.current.toggleRevealAll());
  expect(result.current.isAllRevealed).toBe(true);
  expect(result.current.revealedByItem).toEqual({ "source-0": [0, 1, 2, 3], "source-1": [0, 1] });
  act(() => result.current.toggleRevealAll());
  expect(result.current.isAllRevealed).toBe(false);
  expect(result.current.revealedByItem).toEqual({});
});

it("caps bulk confidence per item and persists legend dismissal for this session", () => {
  const hook = renderHook(() => useSoloLearnState(params));
  act(() => hook.result.current.setAllConfidence(3));
  expect(hook.result.current.confidenceByItem).toEqual({ "source-0": 3, "source-1": 1 });
  act(() => hook.result.current.setConfidence("source-0", 2));
  expect(hook.result.current.confidenceByItem["source-0"]).toBe(2);
  act(() => hook.result.current.dismissConfidenceLegend());
  expect(sessionStorage.getItem("soloLearnConfidenceLegendDismissed:session:source")).toBe("1");
  hook.unmount();
  const remount = renderHook(() => useSoloLearnState(params));
  expect(remount.result.current.isConfidenceLegendDismissed).toBe(true);
});
