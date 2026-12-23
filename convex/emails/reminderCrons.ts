import { internalAction } from "../_generated/server";
import { internal } from "../_generated/api";
import { getTimeZoneDateKey, getTimeZoneDateParts } from "../../lib/timeUtils";
import {
  WEEKLY_GOAL_DAILY_REMINDER_LOCAL_HOUR,
  WEEKLY_GOAL_DAILY_REMINDER_TIMEZONE,
} from "../constants";
import { planFixedReminderEmails } from "./reminderPlanners";
import { getGoalParticipantIds } from "../weeklyGoals/participants";

// Best-effort fan-out: a single failing recipient must not abort the batch, so
// we log and continue. This is intentional batch isolation, not a silent fallback.
async function runEmailSend(send: () => Promise<unknown>, context: string) {
  try {
    await send();
  } catch (error) {
    console.error(`Failed to send reminder email: ${context}`, error);
  }
}

export const sendWeeklyGoalReminders = internalAction({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();

    const lockedGoals = await ctx.runQuery(
      internal.weeklyGoals.getLockedGoalsWithEndDate,
      {}
    );

    for (const goal of lockedGoals) {
      for (const userId of getGoalParticipantIds(goal)) {
        const prefs = await ctx.runQuery(internal.notificationPreferences.getByUserId, {
          userId,
        });

        const plannedSends = planFixedReminderEmails({
          goal,
          toUserId: userId,
          now,
          prefs,
        });

        for (const plannedSend of plannedSends) {
          await runEmailSend(
            () =>
              ctx.runAction(
                internal.emails.notificationEmails.sendNotificationEmail,
                plannedSend
              ),
            `${plannedSend.trigger} ${goal._id} for user ${userId}`
          );
        }
      }
    }
  },
});

export const sendDailyWeeklyGoalReminderEmails = internalAction({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const localTime = getTimeZoneDateParts(now, WEEKLY_GOAL_DAILY_REMINDER_TIMEZONE);

    if (localTime.hour !== WEEKLY_GOAL_DAILY_REMINDER_LOCAL_HOUR) {
      return;
    }

    const lockedGoals = await ctx.runQuery(
      internal.weeklyGoals.getLockedGoalsWithEndDate,
      {}
    );
    const gracePeriodGoals = await ctx.runQuery(
      internal.weeklyGoals.getGoalsInGraceWindow,
      {}
    );
    const dedupeKey = getTimeZoneDateKey(now, WEEKLY_GOAL_DAILY_REMINDER_TIMEZONE);
    const reminders = [
      ...lockedGoals.map((goal) => ({ goal, trigger: "weekly_goal_daily_reminder" as const })),
      ...gracePeriodGoals.map((goal) => ({
        goal,
        trigger: "weekly_goal_grace_period_reminder" as const,
      })),
    ];

    for (const { goal, trigger } of reminders) {
      for (const userId of getGoalParticipantIds(goal)) {
        await runEmailSend(
          () =>
            ctx.runAction(internal.emails.notificationEmails.sendNotificationEmail, {
              trigger,
              toUserId: userId,
              weeklyGoalId: goal._id,
              dedupeKey,
            }),
          `${trigger} ${goal._id} for user ${userId}`
        );
      }
    }
  },
});

export const sendDraftExpiryReminders = internalAction({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const expiringDrafts = await ctx.runQuery(
      internal.weeklyGoals.getDraftGoalsExpiringSoon,
      {}
    );

    for (const goal of expiringDrafts) {
      const alreadySent = await ctx.runQuery(
        internal.emails.emailNotificationLog.checkNotificationSent,
        {
          toUserId: goal.creatorId,
          trigger: "weekly_goal_draft_expiring",
          weeklyGoalId: goal._id,
        }
      );
      if (alreadySent) continue;

      await ctx.runMutation(internal.weeklyGoals.createDraftExpiryNotification, {
        goalId: goal._id,
        now,
      });

      await runEmailSend(
        () =>
          ctx.runAction(internal.emails.notificationEmails.sendNotificationEmail, {
            trigger: "weekly_goal_draft_expiring",
            toUserId: goal.creatorId,
            weeklyGoalId: goal._id,
          }),
        `draft expiry weekly goal ${goal._id} for user ${goal.creatorId}`
      );
    }
  },
});
