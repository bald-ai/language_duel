import type { Id } from "../_generated/dataModel";
import {
  shouldSendWeeklyGoalReminder,
  type NotificationPreferences,
} from "../../lib/notificationPreferences";

type WeeklyGoalReminderGoal = {
  _id: Id<"weeklyGoals">;
  status: string;
  bigBossStatus?: string;
  endDate?: number;
};

type ReminderEmailSend = {
  trigger: "weekly_goal_reminder_1" | "weekly_goal_reminder_2";
  toUserId: Id<"users">;
  weeklyGoalId: Id<"weeklyGoals">;
  reminderOffsetMinutes: number;
};

export function planFixedReminderEmails(args: {
  goal: WeeklyGoalReminderGoal;
  toUserId: Id<"users">;
  now: number;
  prefs: NotificationPreferences;
}): ReminderEmailSend[] {
  const sends: ReminderEmailSend[] = [];

  if (
    shouldSendWeeklyGoalReminder(
      args.goal,
      args.now,
      args.prefs.weeklyGoalReminder1OffsetMinutes
    )
  ) {
    sends.push({
      trigger: "weekly_goal_reminder_1",
      toUserId: args.toUserId,
      weeklyGoalId: args.goal._id,
      reminderOffsetMinutes: args.prefs.weeklyGoalReminder1OffsetMinutes,
    });
  }

  if (
    shouldSendWeeklyGoalReminder(
      args.goal,
      args.now,
      args.prefs.weeklyGoalReminder2OffsetMinutes
    )
  ) {
    sends.push({
      trigger: "weekly_goal_reminder_2",
      toUserId: args.toUserId,
      weeklyGoalId: args.goal._id,
      reminderOffsetMinutes: args.prefs.weeklyGoalReminder2OffsetMinutes,
    });
  }

  return sends;
}
