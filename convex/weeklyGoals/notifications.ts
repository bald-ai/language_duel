import type { MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import {
  dismissChallengeInviteNotificationsByChallengeId,
  dismissWeeklyGoalNotificationsForParticipants,
} from "../notificationHelpers";
import { getGoalParticipantIds } from "./participants";

export async function dismissGoalNotifications(
  ctx: MutationCtx,
  goal: Doc<"weeklyGoals">
) {
  await dismissWeeklyGoalNotificationsForParticipants(
    ctx,
    getGoalParticipantIds(goal),
    [goal._id]
  );
}

export async function dismissChallengeNotifications(
  ctx: MutationCtx,
  participantIds: Id<"users">[],
  challengeIds: Id<"challenges">[]
) {
  for (const challengeId of challengeIds) {
    await dismissChallengeInviteNotificationsByChallengeId(ctx, challengeId, participantIds);
  }
}
