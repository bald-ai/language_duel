import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRelativeTime } from "@/lib/timeUtils";

describe("timeUtils", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T10:15:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("getRelativeTime handles seconds, minutes, hours, days, and fallback date", () => {
    const now = Date.now();

    expect(getRelativeTime(now - 5_000)).toBe("Just now");
    expect(getRelativeTime(now - 5 * 60_000)).toBe("5m ago");
    expect(getRelativeTime(now - 3 * 60 * 60_000)).toBe("3h ago");
    expect(getRelativeTime(now - 2 * 24 * 60 * 60_000)).toBe("2d ago");
    const fallback = getRelativeTime(now - 10 * 24 * 60 * 60_000);
    expect(fallback).not.toContain("ago");
    expect(fallback).not.toBe("Just now");
    expect(fallback).toMatch(/\d+/);
  });
});
