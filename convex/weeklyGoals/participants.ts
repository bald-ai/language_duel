import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { shouldIncludeGoal } from "./readModels";

/** Unfinished goals the two users share, whichever of them created it. */
export async function loadVisibleGoalsBetweenUsers(
  ctx: MutationCtx,
  firstUserId: Id<"users">,
  secondUserId: Id<"users">,
  now: number
): Promise<Doc<"weeklyGoals">[]> {
  const goalsByCreator = await Promise.all(
    [
      { creatorId: firstUserId, partnerId: secondUserId },
      { creatorId: secondUserId, partnerId: firstUserId },
    ].map(async ({ creatorId, partnerId }) => {
      const goals = await ctx.db
        .query("weeklyGoals")
        .withIndex("by_creator", (q) => q.eq("creatorId", creatorId))
        .collect();
      return goals.filter((goal) => goal.partnerId === partnerId && shouldIncludeGoal(goal, now));
    })
  );
  return goalsByCreator.flat();
}

export function getGoalParticipantIds(goal: {
  creatorId: Id<"users">;
  partnerId?: Id<"users">;
}): Id<"users">[] {
  return goal.partnerId === undefined
    ? [goal.creatorId]
    : [goal.creatorId, goal.partnerId];
}

export function getGoalPartnerIdForViewer(
  goal: {
    creatorId: Id<"users">;
    partnerId?: Id<"users">;
  },
  viewerId: Id<"users">
): Id<"users"> | undefined {
  if (goal.creatorId === viewerId) {
    return goal.partnerId;
  }
  if (goal.partnerId === viewerId) {
    return goal.creatorId;
  }
  return undefined;
}

export function isGoalParticipant(
  goal: {
    creatorId: Id<"users">;
    partnerId?: Id<"users">;
  },
  userId: Id<"users">
): boolean {
  return goal.creatorId === userId || goal.partnerId === userId;
}
