import { describe, expect, it } from "vitest";
import {
  areAllThemesCompleted,
  canEditGoalEndDate,
  canToggleGoalThemeCompletion,
  countCompletedThemes,
  formatGoalCountdown,
  getGoalDeleteAt,
  getEffectiveBigBossStatus,
  getEffectiveGoalStatus,
  getEffectiveMiniBossStatus,
  getGoalDraftExpiresAt,
  isGoalPlayable,
  type WeeklyGoalState,
} from "@/lib/weeklyGoals";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const GRACE_PERIOD_MS = 48 * HOUR;
const WEEK_MS = 7 * DAY;

function buildGoal(
  overrides: Partial<WeeklyGoalState> = {}
): WeeklyGoalState {
  return {
    mode: "shared",
    themes: [
      { creatorCompleted: true, partnerCompleted: true },
      { creatorCompleted: false, partnerCompleted: false },
    ],
    status: "locked",
    lockedAt: 1_000,
    endDate: 9_000,
    miniBossStatus: "unavailable",
    bigBossStatus: "unavailable",
    ...overrides,
  };
}

describe("weeklyGoals helpers", () => {
  it("keeps the mini boss unavailable when theme count is below the minimum", () => {
    const goal = buildGoal({
      themes: [{ creatorCompleted: true, partnerCompleted: true }],
    });
    expect(getEffectiveMiniBossStatus(goal, 2_000)).toBe("unavailable");
  });

  it("counts only jointly completed themes", () => {
    expect(
      countCompletedThemes([
        { creatorCompleted: true, partnerCompleted: true },
        { creatorCompleted: true, partnerCompleted: false },
        { creatorCompleted: false, partnerCompleted: true },
      ], "shared")
    ).toBe(1);
  });

  it("counts solo completion from the creator only", () => {
    const themes = [
      { creatorCompleted: true },
      { creatorCompleted: false },
      { creatorCompleted: true },
    ];

    expect(countCompletedThemes(themes, "solo")).toBe(2);
    expect(areAllThemesCompleted(themes, "solo")).toBe(false);
    expect(areAllThemesCompleted(
      [{ creatorCompleted: true }, { creatorCompleted: true }],
      "solo"
    )).toBe(true);
  });

  it("derives the delete deadline from the end date plus the grace window", () => {
    const endDate = 1_000;
    expect(getGoalDeleteAt(endDate)).toBe(endDate + GRACE_PERIOD_MS);
  });

  it("derives the draft expiry from createdAt plus the draft TTL", () => {
    const createdAt = 1_000;
    expect(getGoalDraftExpiresAt(createdAt)).toBe(createdAt + WEEK_MS);
  });

  it("formats the countdown as total-hours hh:mm:ss", () => {
    expect(formatGoalCountdown((47 * 60 * 60 + 59 * 60 + 59) * 1_000)).toBe("47:59:59");
  });

  it("returns draft as the effective status for unlocked goals", () => {
    expect(
      getEffectiveGoalStatus(
        buildGoal({ status: "draft", lockedAt: undefined, endDate: undefined }),
        2_000
      )
    ).toBe("draft");
  });

  it("treats the grace window as grace_period but still playable", () => {
    const now = 9_001;
    const goal = buildGoal();

    expect(getEffectiveGoalStatus(goal, now)).toBe("grace_period");
    expect(isGoalPlayable(goal, now)).toBe(true);
  });

  it("unlocks the mini boss early once half the themes are jointly completed", () => {
    expect(getEffectiveMiniBossStatus(buildGoal(), 2_000)).toBe("ready");
  });

  it("keeps the mini boss unavailable until enough themes are jointly completed", () => {
    expect(
      getEffectiveMiniBossStatus(
        buildGoal({
          themes: [
            { creatorCompleted: true, partnerCompleted: false },
            { creatorCompleted: false, partnerCompleted: false },
          ],
        }),
        5_000
      )
    ).toBe("unavailable");
  });

  it("keeps bosses unavailable while completed themes are still in draft planning", () => {
    const goal = buildGoal({
      themes: [
        { creatorCompleted: true, partnerCompleted: true },
        { creatorCompleted: true, partnerCompleted: true },
      ],
      status: "draft",
      lockedAt: undefined,
      miniBossStatus: "unavailable",
      bigBossStatus: "unavailable",
    });

    expect(getEffectiveMiniBossStatus(goal, 5_000)).toBe("unavailable");
    expect(getEffectiveBigBossStatus(goal, 5_000)).toBe("unavailable");
    expect(isGoalPlayable(goal, 5_000)).toBe(false);
  });

  it("keeps the mini boss unavailable once all shared themes are done", () => {
    const goal = buildGoal({
      themes: [
        { creatorCompleted: true, partnerCompleted: true },
        { creatorCompleted: true, partnerCompleted: true },
      ],
    });

    expect(getEffectiveMiniBossStatus(goal, 4_000)).toBe("unavailable");
    expect(getEffectiveBigBossStatus(goal, 4_000)).toBe("ready");
    expect(isGoalPlayable(goal, 4_000)).toBe(true);
  });

  it("keeps the mini boss unavailable after big boss opens even when mini was defeated", () => {
    const goal = buildGoal({
      themes: [
        { creatorCompleted: true, partnerCompleted: true },
        { creatorCompleted: true, partnerCompleted: true },
      ],
      miniBossStatus: "defeated",
    });

    expect(getEffectiveMiniBossStatus(goal, 4_000)).toBe("unavailable");
  });

  it("allows editing the end date while drafting", () => {
    expect(
      canEditGoalEndDate(
        buildGoal({ status: "draft", lockedAt: undefined, endDate: 9_000 }),
        2_000
      )
    ).toBe(true);
  });

  it("blocks end-date edits once both people locked the goal", () => {
    expect(canEditGoalEndDate(buildGoal({ status: "locked" }), 4_000)).toBe(false);
  });

  it("blocks end-date edits after all themes are completed", () => {
    const goal = buildGoal({
      themes: [
        { creatorCompleted: true, partnerCompleted: true },
        { creatorCompleted: true, partnerCompleted: true },
      ],
      miniBossStatus: "defeated",
    });

    expect(canEditGoalEndDate(goal, 4_000)).toBe(false);
  });

  it("keeps end-date edits blocked during grace", () => {
    expect(canEditGoalEndDate(buildGoal(), 9_001)).toBe(false);
  });

  it("allows triggering the mini boss during the grace window", () => {
    const goal = buildGoal();
    expect(isGoalPlayable(goal, 5_000)).toBe(true);
    expect(getEffectiveMiniBossStatus(goal, 5_000)).toBe("ready");
    expect(isGoalPlayable(goal, 9_001)).toBe(true);
    expect(getEffectiveMiniBossStatus(goal, 9_001)).toBe("ready");
  });

  it("centralizes whether a weekly-goal theme can be toggled", () => {
    expect(canToggleGoalThemeCompletion({ effectiveStatus: "draft" })).toBe(true);
    expect(canToggleGoalThemeCompletion({ effectiveStatus: "locked" })).toBe(true);
    expect(canToggleGoalThemeCompletion({ effectiveStatus: "grace_period" })).toBe(true);
    expect(canToggleGoalThemeCompletion({ effectiveStatus: "completed" })).toBe(false);
    expect(canToggleGoalThemeCompletion({ effectiveStatus: undefined })).toBe(false);
  });
});
