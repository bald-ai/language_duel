"use client";

import { useState, type ReactNode } from "react";
import { InviteLanguageChoice } from "@/app/components/InviteLanguageChoice";
import type { LearningLanguage } from "@/lib/languages";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { formatVisibleUser } from "@/lib/userDisplay";
import { OWN_WORDS_DUEL_NAME } from "@/lib/duel/ownWords";
import { DUEL_MODE_LABELS } from "@/lib/duelMode";
import { getLanguageName } from "@/lib/languages";
import {
  isChallengeInvitePayload,
  isWeeklyGoalPayload,
  type WeeklyGoalNotificationEvent,
  type ChallengeInvitePayload,
} from "@/convex/notificationPayloads";
import {
  ActionButton,
  NotificationActions,
  NotificationCardShell,
} from "./NotificationCardShell";
import { BellIcon, CalendarIcon, SwordIcon, UserPlusIcon } from "./notificationIcons";
import { themeCountLabel, type NotificationCardProps } from "./notificationCardModel";

export function FriendRequestCard({ notification, actions }: NotificationCardProps) {
  const userName = formatVisibleUser(notification.fromUser);
  const id = notification._id;
  return (
    <NotificationCardShell
      notificationId={id}
      icon={<UserPlusIcon />}
      createdAt={notification.createdAt}
      message={`${userName} wants to add you as a friend`}
      actions={
        <NotificationActions>
          <ActionButton onClick={() => actions.acceptFriendRequest(id)} variant="accept" dataTestId={`notification-${id}-accept-friend`}>
            Accept
          </ActionButton>
          <ActionButton onClick={() => actions.rejectFriendRequest(id)} variant="reject" dataTestId={`notification-${id}-reject-friend`}>
            Reject
          </ActionButton>
        </NotificationActions>
      }
    />
  );
}

export function ChallengeInviteCard({ notification, actions }: NotificationCardProps) {
  const [pickedLanguage, setPickedLanguage] = useState<LearningLanguage | null>(null);
  const userName = formatVisibleUser(notification.fromUser);
  const id = notification._id;
  const payload = notification.payload;
  if (!isChallengeInvitePayload(payload)) throw new Error("Challenge notification has an invalid payload");
  if (payload.ownWords) return <OwnWordsInviteCard notification={notification} payload={payload} actions={actions} />;
  const themeName = payload.themeName;
  const language = pickedLanguage ?? payload.languages.opponent;
  return (
    <NotificationCardShell
      notificationId={id}
      icon={<SwordIcon />}
      createdAt={notification.createdAt}
      message={
        <>
          {userName} challenged you: <span className="font-semibold">{themeName}</span>
          <ChallengeInviteChips payload={payload} />
          <InviteLanguageChoice
            challengeId={payload.challengeId}
            languages={payload.languages}
            challengerName={userName}
            value={language}
            onChange={setPickedLanguage}
            testIdPrefix={`notification-${id}`}
          />
        </>
      }
      actions={
        <NotificationActions>
          <ActionButton onClick={() => actions.acceptChallenge(id, language)} variant="accept" dataTestId={`notification-${id}-accept-challenge`}>
            Accept
          </ActionButton>
          <ActionButton onClick={() => actions.declineChallenge(id)} variant="reject" dataTestId={`notification-${id}-decline-challenge`}>
            Decline
          </ActionButton>
        </NotificationActions>
      }
    />
  );
}

/** Accepting needs the viewer's own language and themes, so it opens a picker. */
function OwnWordsInviteCard({
  notification,
  payload,
  actions,
}: NotificationCardProps & { payload: ChallengeInvitePayload }) {
  const id = notification._id;
  return (
    <NotificationCardShell
      notificationId={id}
      icon={<SwordIcon />}
      createdAt={notification.createdAt}
      message={
        <>
          {formatVisibleUser(notification.fromUser)} challenged you to an {OWN_WORDS_DUEL_NAME}. They play{" "}
          <span className="font-semibold">{payload.themeName}</span> in{" "}
          {getLanguageName(payload.languages.challenger)}, you play your own words.
          <ChallengeInviteChips payload={payload} />
        </>
      }
      actions={
        <NotificationActions>
          <ActionButton
            onClick={() => actions.pickOwnWords(payload.challengeId)}
            variant="accept"
            dataTestId={`notification-${id}-pick-own-words`}
          >
            Pick your words
          </ActionButton>
          <ActionButton
            onClick={() => actions.declineChallenge(id)}
            variant="reject"
            dataTestId={`notification-${id}-decline-challenge`}
          >
            Decline
          </ActionButton>
        </NotificationActions>
      }
    />
  );
}

function weeklyGoalContent(
  notification: NotificationCardProps["notification"],
  actions: NotificationCardProps["actions"],
  event: WeeklyGoalNotificationEvent,
  archiveLabel: string
): { message: ReactNode; actions: ReactNode } {
  const userName = formatVisibleUser(notification.fromUser);
  const id = notification._id;

  const viewButton = (
    <ActionButton onClick={() => actions.viewWeeklyGoal()} variant="accept" dataTestId={`notification-${id}-view-weekly-goal`}>
      View
    </ActionButton>
  );
  const dismissButton = (label: string) => (
    <ActionButton onClick={() => actions.dismissWeeklyGoal(id)} variant="dismiss" dataTestId={`notification-${id}-dismiss-weekly-goal`}>
      {label}
    </ActionButton>
  );
  const archiveButton = (
    <ActionButton onClick={() => actions.archiveCompletedGoalThemes(id)} variant="secondary" dataTestId={`notification-${id}-archive-completed-goal-themes`}>
      {archiveLabel}
    </ActionButton>
  );

  if (event === "partner_locked") {
    return {
      message: `${userName} locked their weekly goal. Your turn.`,
      actions: <NotificationActions>{viewButton}{dismissButton("Dismiss")}</NotificationActions>,
    };
  }
  if (event === "goal_unlocked") {
    return {
      message: `${userName} changed the weekly goal, so your lock was removed. Review it and lock again.`,
      actions: <NotificationActions>{viewButton}{dismissButton("Dismiss")}</NotificationActions>,
    };
  }
  if (event === "goal_activated") {
    return {
      message: `${userName} locked the weekly goal. It is now ready to play.`,
      actions: <NotificationActions>{viewButton}{dismissButton("Dismiss")}</NotificationActions>,
    };
  }
  if (event === "goal_completed") {
    return {
      message: `You and ${userName} defeated the weekly goal. Nice work. Want to clean up your theme list?`,
      actions: (
        <NotificationActions>
          <ActionButton onClick={() => actions.dismissWeeklyGoal(id)} variant="accept" dataTestId={`notification-${id}-dismiss-weekly-goal`}>
            Nice
          </ActionButton>
          {archiveButton}
        </NotificationActions>
      ),
    };
  }
  if (event === "goal_completed_solo") {
    return {
      message: "You defeated your weekly goal.",
      actions: (
        <NotificationActions>
          {viewButton}
          {archiveButton}
          {dismissButton("Dismiss")}
        </NotificationActions>
      ),
    };
  }
  if (event === "declined") {
    return {
      message: `${userName} declined your weekly goal invitation`,
      actions: <NotificationActions>{dismissButton("OK")}</NotificationActions>,
    };
  }
  return {
    message: `${userName} invited you to a weekly goal`,
    actions: (
      <NotificationActions>
        {viewButton}
        <ActionButton onClick={() => actions.declineWeeklyGoal(id)} variant="reject" dataTestId={`notification-${id}-decline-weekly-goal`}>
          Decline
        </ActionButton>
      </NotificationActions>
    ),
  };
}

export function WeeklyGoalCard({ notification, actions }: NotificationCardProps) {
  const payload = notification.payload;
  if (!isWeeklyGoalPayload(payload)) throw new Error("Weekly goal notification has an invalid payload");
  const archiveLabel = `Archive ${themeCountLabel(payload.themeCount)}`;
  const content = weeklyGoalContent(notification, actions, payload.event, archiveLabel);
  return (
    <NotificationCardShell
      notificationId={notification._id}
      icon={<CalendarIcon />}
      createdAt={notification.createdAt}
      message={content.message}
      actions={content.actions}
    />
  );
}

export function DraftExpiringCard({ notification, actions }: NotificationCardProps) {
  const id = notification._id;
  return (
    <NotificationCardShell
      notificationId={id}
      icon={<CalendarIcon />}
      createdAt={notification.createdAt}
      message="Your weekly goal draft expires in 24 hours. Lock it or it will be removed."
      actions={
        <NotificationActions>
          <ActionButton onClick={() => actions.viewWeeklyGoal()} variant="accept" dataTestId={`notification-${id}-view-weekly-goal`}>
            View
          </ActionButton>
          <ActionButton onClick={() => actions.dismiss(id)} variant="dismiss" dataTestId={`notification-${id}-dismiss`}>
            Dismiss
          </ActionButton>
        </NotificationActions>
      }
    />
  );
}

export function GenericNotificationCard({ notification, actions }: NotificationCardProps) {
  const id = notification._id;
  return (
    <NotificationCardShell
      notificationId={id}
      icon={<BellIcon />}
      createdAt={notification.createdAt}
      message="You have a notification"
      actions={
        <NotificationActions>
          <ActionButton onClick={() => actions.dismiss(id)} variant="dismiss" dataTestId={`notification-${id}-dismiss`}>
            Dismiss
          </ActionButton>
        </NotificationActions>
      }
    />
  );
}

function ChallengeInviteChips({ payload }: { payload: ChallengeInvitePayload }) {
  const difficulty = payload.duelDifficultyPreset;
  const duelMode = payload.duelMode;
  const colors = useAppearanceColors();

  return (
    <span className="mt-2 flex flex-wrap gap-1.5">
      {difficulty && (
        <span
          className="rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide"
          style={{
            backgroundColor: `${colors.secondary.DEFAULT}22`,
            color: colors.secondary.dark,
          }}
        >
          {difficulty}
        </span>
      )}
      {duelMode && (
        <span
          className="rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide"
          style={{
            backgroundColor: `${colors.cta.DEFAULT}22`,
            color: colors.cta.dark,
          }}
          data-testid="notification-challenge-mode"
        >
          {DUEL_MODE_LABELS[duelMode]}
        </span>
      )}
    </span>
  );
}
