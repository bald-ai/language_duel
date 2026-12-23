"use client";

import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { getErrorMessage } from "@/lib/errors";
import { themeCountLabel, type NotificationCardActions } from "../components/notificationCardModel";

async function runCardAction<Result>(
  action: Promise<Result>,
  failureMessage: string,
  onSuccess?: (result: Result) => void
) {
  try {
    const result = await action;
    onSuccess?.(result);
  } catch (error) {
    console.error(`${failureMessage}:`, error);
    toast.error(getErrorMessage(error, failureMessage));
  }
}

/** Server calls, toasts and navigation behind the buttons on the notification cards. */
export function useNotificationCardActions(onClose: () => void): NotificationCardActions {
  const router = useRouter();
  const acceptFriendRequest = useMutation(api.friends.acceptFriendRequestNotification);
  const rejectFriendRequest = useMutation(api.friends.rejectFriendRequestNotification);
  const acceptChallenge = useMutation(api.challenges.acceptChallengeFromNotification);
  const declineChallenge = useMutation(api.challenges.declineChallengeFromNotification);
  const declineWeeklyGoal = useMutation(api.weeklyGoals.declineWeeklyGoalInvitation);
  const dismissWeeklyGoal = useMutation(api.weeklyGoals.dismissWeeklyGoalInvitation);
  const archiveCompletedGoalThemes = useMutation(api.weeklyGoals.archiveCompletedGoalThemesFromNotification);
  const dismiss = useMutation(api.notifications.dismissNotification);

  return {
    acceptFriendRequest: (notificationId) =>
      runCardAction(acceptFriendRequest({ notificationId }), "Failed to accept friend request", () => {
        toast.success("Friend request accepted!");
      }),
    rejectFriendRequest: (notificationId) =>
      runCardAction(rejectFriendRequest({ notificationId }), "Failed to reject friend request", () => {
        toast.success("Friend request rejected");
      }),
    acceptChallenge: (notificationId) =>
      runCardAction(acceptChallenge({ notificationId }), "Failed to accept challenge", ({ duelId }) => {
        toast.success("Challenge accepted!");
        onClose();
        router.push(`/duel/${duelId}`);
      }),
    declineChallenge: (notificationId) =>
      runCardAction(declineChallenge({ notificationId }), "Failed to decline challenge", () => {
        toast.success("Challenge declined");
      }),
    viewWeeklyGoal: () => {
      onClose();
      router.push("/goals");
    },
    declineWeeklyGoal: (notificationId) =>
      runCardAction(declineWeeklyGoal({ notificationId }), "Failed to decline weekly goal invitation", () => {
        toast.success("Weekly goal invitation declined");
      }),
    dismissWeeklyGoal: (notificationId) =>
      runCardAction(dismissWeeklyGoal({ notificationId }), "Failed to dismiss notification"),
    archiveCompletedGoalThemes: (notificationId) =>
      runCardAction(
        archiveCompletedGoalThemes({ notificationId }),
        "Failed to archive themes",
        ({ archivedCount }) => {
          toast.success(
            archivedCount === 0 ? "Themes already archived" : `Archived ${themeCountLabel(archivedCount)}`
          );
        }
      ),
    dismiss: (notificationId) =>
      runCardAction(dismiss({ notificationId }), "Failed to dismiss notification"),
  };
}
