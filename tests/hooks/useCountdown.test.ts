import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useCountdown } from "@/app/goals/hooks/useCountdown";

describe("useCountdown", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T10:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts down every second and stops at zero", () => {
    const target = Date.now() + 3_000;
    const { result } = renderHook(() => useCountdown(target));
    expect(result.current).toBe(3_000);

    act(() => { vi.advanceTimersByTime(1_000); });
    expect(result.current).toBe(2_000);

    act(() => { vi.advanceTimersByTime(3_000); });
    expect(result.current).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("is zero for past timestamps", () => {
    const { result } = renderHook(() => useCountdown(Date.now() - 1));
    expect(result.current).toBe(0);
  });
});
