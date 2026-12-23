import { describe, expect, it } from "vitest";
import {
  getSoloLearnTimerLabel,
  shouldShowSoloLearnTimer,
  SOLO_INFINITE_STUDY_SECONDS,
} from "@/lib/soloLearnTimer";

describe("solo learn timer", () => {

  it("getSoloLearnTimerLabel uses infinity symbol for the sentinel", () => {
    expect(getSoloLearnTimerLabel(SOLO_INFINITE_STUDY_SECONDS)).toBe("∞");
    expect(getSoloLearnTimerLabel(600)).toBe("10:00");
    expect(getSoloLearnTimerLabel(900)).toBe("15:00");
  });

  it("hides the running timer for durations above 30 minutes", () => {
    expect(shouldShowSoloLearnTimer(1800)).toBe(true);
    expect(shouldShowSoloLearnTimer(1801)).toBe(false);
    expect(shouldShowSoloLearnTimer(SOLO_INFINITE_STUDY_SECONDS)).toBe(false);
  });
});
