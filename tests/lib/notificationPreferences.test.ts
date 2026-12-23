import { describe, expect, it } from "vitest";
import {
  DEFAULT_NOTIFICATION_PREFS,
  isNotificationEnabled,
  shouldSendWeeklyGoalReminder,
} from "@/lib/notificationPreferences";
import {
  NOTIFICATION_EMAIL_TRIGGERS,
  NOTIFICATION_EMAIL_TRIGGER_DEFINITIONS,
} from "@/lib/notifications/definitions";
import { formatScheduledTimeForEmail } from "@/lib/timeUtils";

describe("notificationPreferences", () => {

  describe("isNotificationEnabled trigger behavior", () => {

    it.each(NOTIFICATION_EMAIL_TRIGGERS)(
      "enables %s by default when both category and trigger are enabled",
      (trigger) => {
        expect(isNotificationEnabled(trigger, DEFAULT_NOTIFICATION_PREFS)).toBe(true);
      }
    );

    it("returns false for unsupported triggers", () => {
      expect(isNotificationEnabled("nonexistent_trigger" as never, DEFAULT_NOTIFICATION_PREFS)).toBe(
        false
      );
    });

    const categoryTestCases = [
      {
        category: "challengeInviteEmailsEnabled" as const,
        triggers: ["immediate_challenge_invite"] as const,
      },
      {
        category: "weeklyGoalEmailsEnabled" as const,
        triggers: [
          "weekly_goal_invite",
          "weekly_goal_locked",
          "weekly_goal_accepted",
          "weekly_goal_daily_reminder",
          "weekly_goal_draft_expiring",
          "weekly_goal_grace_period_reminder",
          "weekly_goal_reminder_1",
          "weekly_goal_reminder_2",
        ] as const,
      },
    ];

    it.each(categoryTestCases)(
      "disables all $category triggers when the category is off",
      ({ category, triggers }) => {
        const prefs = { ...DEFAULT_NOTIFICATION_PREFS, [category]: false };
        triggers.forEach((trigger) => {
          expect(isNotificationEnabled(trigger, prefs)).toBe(false);
        });
      }
    );

    const specificTriggerTestCases = NOTIFICATION_EMAIL_TRIGGERS.map((trigger) => ({
      trigger,
      pref: NOTIFICATION_EMAIL_TRIGGER_DEFINITIONS[trigger].trigger,
    }));

    it.each(specificTriggerTestCases)(
      "disables $trigger when $pref is false",
      ({ trigger, pref }) => {
        const prefs = { ...DEFAULT_NOTIFICATION_PREFS, [pref]: false };
        expect(isNotificationEnabled(trigger, prefs)).toBe(false);
      }
    );

    it("keeps grace period reminders when only the daily ones are off", () => {
      expect(
        isNotificationEnabled("weekly_goal_grace_period_reminder", {
          ...DEFAULT_NOTIFICATION_PREFS,
          weeklyGoalDailyReminderEmailEnabled: false,
        })
      ).toBe(true);
    });
  });

  describe("shouldSendWeeklyGoalReminder", () => {
    const HOUR = 60 * 60 * 1000;

    it("returns true when within reminder window", () => {
      const now = Date.now();
      const goal = { endDate: now + 24 * HOUR, status: "locked", bigBossStatus: "unavailable" };
      expect(shouldSendWeeklyGoalReminder(goal, now, 24 * 60)).toBe(true);
    });

    it("returns true when a cron is delayed by the 2 hour window", () => {
      const now = Date.now();
      const goal = { endDate: now + 23 * HOUR, status: "locked", bigBossStatus: "unavailable" };
      expect(shouldSendWeeklyGoalReminder(goal, now, 24 * 60)).toBe(true);
    });

    it("returns false when too early for reminder", () => {
      const now = Date.now();
      const goal = { endDate: now + 48 * HOUR, status: "locked", bigBossStatus: "unavailable" };
      expect(shouldSendWeeklyGoalReminder(goal, now, 24 * 60)).toBe(false);
    });

    it("returns false when goal is not locked", () => {
      const now = Date.now();
      const goal = { endDate: now + 20 * HOUR, status: "draft", bigBossStatus: "unavailable" };
      expect(shouldSendWeeklyGoalReminder(goal, now, 24 * 60)).toBe(false);
    });

    it("returns false when goal has no endDate", () => {
      const now = Date.now();
      const goal = { status: "locked", bigBossStatus: "unavailable" };
      expect(shouldSendWeeklyGoalReminder(goal, now, 24 * 60)).toBe(false);
    });

    it("returns false when already in grace period", () => {
      const now = Date.now();
      const goal = { endDate: now - 1 * HOUR, status: "locked", bigBossStatus: "unavailable" };
      expect(shouldSendWeeklyGoalReminder(goal, now, 24 * 60)).toBe(false);
    });

    it("returns false when the big boss is already defeated", () => {
      const now = Date.now();
      const goal = { endDate: now + 24 * HOUR, status: "locked", bigBossStatus: "defeated" };
      expect(shouldSendWeeklyGoalReminder(goal, now, 24 * 60)).toBe(false);
    });
  });

  describe("formatScheduledTimeForEmail", () => {
    it("formats timestamp in Europe/Prague timezone", () => {
      const timestamp = Date.UTC(2026, 1, 3, 15, 0, 0);
      const result = formatScheduledTimeForEmail(timestamp, "Europe/Prague");
      expect(result).toContain("16:00");
      expect(result).toContain("Feb");
      expect(result).toContain("3");
    });

    it("prints midnight as 00:00 of the new day", () => {
      const midnightInPrague = Date.UTC(2026, 1, 3, 23, 0, 0);
      expect(formatScheduledTimeForEmail(midnightInPrague, "Europe/Prague")).toBe("Feb 4, 2026 at 00:00");
    });
  });
});
