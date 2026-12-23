import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useReverseAnswers } from "@/app/game/sabotage/hooks/useReverseAnswers";
import { REVERSE_HOLD_MS, REVERSE_SCRAMBLE_MS } from "@/lib/sabotage/constants";
import type { SabotageEffect } from "@/lib/sabotage/types";

type Props = { activeSabotage: SabotageEffect | null; answers: string[] };

const sortedLetters = (text: string) => [...text].sort().join("");

describe("useReverseAnswers", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows the answers, scrambles them, ends reversed, and clears when the sabotage stops", () => {
    const { result, rerender } = renderHook((props: Props) => useReverseAnswers(props), {
      initialProps: { activeSabotage: "reverse", answers: ["perro", "el gato"] },
    });
    act(() => vi.advanceTimersByTime(0));
    expect(result.current.reverseAnimatedAnswers).toEqual(["perro", "el gato"]);

    act(() => vi.advanceTimersByTime(REVERSE_HOLD_MS));
    expect(result.current.reverseAnimatedAnswers?.map(sortedLetters)).toEqual(
      ["perro", "el gato"].map(sortedLetters)
    );

    act(() => vi.advanceTimersByTime(REVERSE_SCRAMBLE_MS * 2));
    expect(result.current.reverseAnimatedAnswers).toEqual(["orrep", "otag le"]);

    rerender({ activeSabotage: null, answers: ["perro", "el gato"] });
    act(() => vi.advanceTimersByTime(0));
    expect(result.current.reverseAnimatedAnswers).toBeNull();
  });

  it("stays reversed when a duel update delivers the same answers again", () => {
    const { result, rerender } = renderHook((props: Props) => useReverseAnswers(props), {
      initialProps: { activeSabotage: "reverse", answers: ["perro"] },
    });
    act(() => vi.advanceTimersByTime(REVERSE_HOLD_MS + REVERSE_SCRAMBLE_MS * 2));
    expect(result.current.reverseAnimatedAnswers).toEqual(["orrep"]);

    rerender({ activeSabotage: "reverse", answers: ["perro"] });
    act(() => vi.advanceTimersByTime(0));
    expect(result.current.reverseAnimatedAnswers).toEqual(["orrep"]);
  });
});
