import type { MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { deleteWeeklyGoalThemeSnapshots } from "../helpers/weeklyGoalSnapshots";
import { dismissWeeklyGoalNotificationsForParticipants } from "../notificationHelpers";
import { GRACE_PERIOD_MS, WEEKLY_GOAL_DRAFT_TTL_MS } from "../constants";
import { isGoalPastGracePeriod } from "../../lib/cleanupExpiry";
import { dismissChallengeNotifications } from "./notifications";
import { getGoalParticipantIds, loadVisibleGoalsBetweenUsers } from "./participants";

export async function deleteGoalPlayRecordsForGoal(
  ctx: MutationCtx,
  goal: Doc<"weeklyGoals">
) {
  const challenges = await ctx.db
    .query("challenges")
    .withIndex("by_weeklyGoalId", (q) => q.eq("weeklyGoalId", goal._id))
    .collect();

  const challengeIds = challenges.map((challenge) => challenge._id);
  await dismissChallengeNotifications(ctx, getGoalParticipantIds(goal), challengeIds);

  for (const challenge of challenges) {
    await ctx.db.delete(challenge._id);
  }

  const duels = await ctx.db
    .query("duels")
    .withIndex("by_weeklyGoalId", (q) => q.eq("weeklyGoalId", goal._id))
    .collect();
  for (const duel of duels) {
    await ctx.db.delete(duel._id);
  }

  const soloPracticeSessions = await ctx.db
    .query("soloPracticeSessions")
    .withIndex("by_weeklyGoalId", (q) => q.eq("weeklyGoalId", goal._id))
    .collect();
  for (const session of soloPracticeSessions) {
    await ctx.db.delete(session._id);
  }
}

export async function deleteGoalAndRelatedData(
  ctx: MutationCtx,
  goal: Doc<"weeklyGoals">
) {
  await deleteGoalPlayRecordsForGoal(ctx, goal);
  await deleteWeeklyGoalThemeSnapshots(ctx, goal._id);
  await ctx.db.delete(goal._id);
}

export async function closeVisibleGoalsBetweenParticipants(
  ctx: MutationCtx,
  firstUserId: Id<"users">,
  secondUserId: Id<"users">
): Promise<number> {
  const visibleGoals = await loadVisibleGoalsBetweenUsers(
    ctx,
    firstUserId,
    secondUserId,
    Date.now()
  );
  await dismissAndDeleteGoals(ctx, visibleGoals);
  return visibleGoals.length;
}

async function dismissAndDeleteGoals(
  ctx: MutationCtx,
  goals: Doc<"weeklyGoals">[]
) {
  if (goals.length === 0) return;

  const participantIds = [...new Set(goals.flatMap(getGoalParticipantIds))];
  const goalIds = goals.map((goal) => goal._id);

  await dismissWeeklyGoalNotificationsForParticipants(
    ctx,
    participantIds,
    goalIds
  );

  for (const goal of goals) {
    await deleteGoalAndRelatedData(ctx, goal);
  }
}

export async function runWeeklyGoalRetentionCleanup(ctx: MutationCtx) {
  const now = Date.now();

  const lockedGoalsPastEndDate = await ctx.db
    .query("weeklyGoals")
    .withIndex("by_status_endDate", (q) =>
      q.eq("status", "locked").lt("endDate", now)
    )
    .collect();

  const gracePeriodGoalsPastGrace = await ctx.db
    .query("weeklyGoals")
    .withIndex("by_status_endDate", (q) =>
      q.eq("status", "grace_period").lt("endDate", now - GRACE_PERIOD_MS)
    )
    .collect();

  const expiredDraftGoals = await ctx.db
    .query("weeklyGoals")
    .withIndex("by_status_createdAt", (q) =>
      q.eq("status", "draft").lt("createdAt", now - WEEKLY_GOAL_DRAFT_TTL_MS)
    )
    .collect();

  const goalsToDelete = [
    ...lockedGoalsPastEndDate.filter((goal) =>
      isGoalPastGracePeriod(goal.endDate, now, GRACE_PERIOD_MS)
    ),
    ...gracePeriodGoalsPastGrace,
    ...expiredDraftGoals,
  ];

  const goalsToMoveToGracePeriod = lockedGoalsPastEndDate.filter(
    (goal) => !isGoalPastGracePeriod(goal.endDate, now, GRACE_PERIOD_MS)
  );

  for (const goal of goalsToMoveToGracePeriod) {
    await ctx.db.patch(goal._id, { status: "grace_period" });
  }

  await dismissAndDeleteGoals(ctx, goalsToDelete);
}
