import { act, fireEvent, render, screen } from "@testing-library/react";
import { getFunctionName } from "convex/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationsTab } from "@/app/notifications/components/NotificationsTab";
import { NOTIFICATION_TYPES } from "@/app/notifications/constants";

const state = vi.hoisted(() => ({
  notifications: undefined as unknown,
  calls: vi.fn(),
  results: {} as Record<string, unknown>,
  push: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("convex/react", () => ({
  useQuery: () => state.notifications,
  useMutation: (reference: Parameters<typeof getFunctionName>[0]) => async (args: unknown) => {
    const name = getFunctionName(reference);
    state.calls(name, args);
    const result = state.results[name];
    if (result instanceof Error) throw result;
    return result;
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: state.push }) }));
vi.mock("sonner", () => ({ toast: { success: state.success, error: state.error } }));

const { CHALLENGE_INVITE, FRIEND_REQUEST, WEEKLY_GOAL_INVITATION, WEEKLY_GOAL_DRAFT_EXPIRING } = NOTIFICATION_TYPES;
const challengePayload = { challengeId: "challenge_1", themeName: "Test Theme" };
const goalPayload = (event: string, themeCount = 2) => ({ goalId: "goal_1", themeCount, event });

function notification(type: string, payload: unknown, id = "notif_1") {
  return { _id: id, type, payload, fromUser: { nickname: "Alex" }, createdAt: Date.now(), status: "pending" };
}

function mount(...notifications: unknown[]) {
  state.notifications = notifications;
  const onClose = vi.fn();
  render(<NotificationsTab onClose={onClose} />);
  return onClose;
}

const press = (suffix: string, id = "notif_1") =>
  act(async () => fireEvent.click(screen.getByTestId(`notification-${id}-${suffix}`)));

describe("NotificationsTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    state.notifications = undefined;
    state.results = {};
  });
  afterEach(() => vi.restoreAllMocks());

  it("shows neither the list nor the empty state while loading", () => {
    render(<NotificationsTab onClose={vi.fn()} />);
    expect(screen.queryByTestId("notifications-empty-state")).not.toBeInTheDocument();
    expect(screen.queryByTestId("notifications-tab")).not.toBeInTheDocument();
  });

  it("renders the empty state when there are no notifications", () => {
    mount();
    expect(screen.getByTestId("notifications-empty-state")).toBeInTheDocument();
  });

  it("names the duel mode on challenge invites", () => {
    mount(
      notification(CHALLENGE_INVITE, { ...challengePayload, duelMode: "pve" }, "pve"),
      notification(CHALLENGE_INVITE, { ...challengePayload, duelMode: "pvp" }, "pvp")
    );
    expect(screen.getByText("PvE")).toBeInTheDocument();
    expect(screen.getByText("PvP")).toBeInTheDocument();
  });

  it.each([
    ["partner_locked", "Alex locked their weekly goal. Your turn.", ["View", "Dismiss"]],
    ["goal_unlocked", "Alex changed the weekly goal, so your lock was removed. Review it and lock again.", ["View", "Dismiss"]],
    ["goal_activated", "Alex locked the weekly goal. It is now ready to play.", ["View", "Dismiss"]],
    ["goal_completed", "You and Alex defeated the weekly goal. Nice work. Want to clean up your theme list?", ["Nice", "Archive 2 themes"]],
    ["goal_completed_solo", "You defeated your weekly goal.", ["View", "Archive 2 themes", "Dismiss"]],
    ["declined", "Alex declined your weekly goal invitation", ["OK"]],
    ["invite", "Alex invited you to a weekly goal", ["View", "Decline"]],
  ])("explains the weekly goal event %s and offers its actions", (event, message, buttons) => {
    mount(notification(WEEKLY_GOAL_INVITATION, goalPayload(event)));
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(buttons);
  });

  it("accepts a challenge, closes the panel and opens the returned duel", async () => {
    state.results["challenges:acceptChallengeFromNotification"] = { duelId: "duel_123" };
    const onClose = mount(notification(CHALLENGE_INVITE, challengePayload));
    await press("accept-challenge");
    expect(state.calls).toHaveBeenCalledExactlyOnceWith("challenges:acceptChallengeFromNotification", { notificationId: "notif_1" });
    expect(state.success).toHaveBeenCalledExactlyOnceWith("Challenge accepted!");
    expect(onClose).toHaveBeenCalledOnce();
    expect(state.push).toHaveBeenCalledExactlyOnceWith("/duel/duel_123");
  });

  it.each([
    [2, 2, "Archive 2 themes", "Archived 2 themes"],
    [1, 0, "Archive 1 theme", "Themes already archived"],
  ])("archives the themes of a completed goal (%i in the goal, %i archived)", async (themeCount, archivedCount, label, message) => {
    state.results["weeklyGoals:archiveCompletedGoalThemesFromNotification"] = { archivedCount };
    mount(notification(WEEKLY_GOAL_INVITATION, goalPayload("goal_completed", themeCount)));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: label })));
    expect(state.calls).toHaveBeenCalledExactlyOnceWith("weeklyGoals:archiveCompletedGoalThemesFromNotification", { notificationId: "notif_1" });
    expect(state.success).toHaveBeenCalledExactlyOnceWith(message);
  });

  it.each([
    ["accept-friend", FRIEND_REQUEST, {}, "friends:acceptFriendRequestNotification", "Friend request accepted!"],
    ["reject-friend", FRIEND_REQUEST, {}, "friends:rejectFriendRequestNotification", "Friend request rejected"],
    ["decline-challenge", CHALLENGE_INVITE, challengePayload, "challenges:declineChallengeFromNotification", "Challenge declined"],
    ["decline-weekly-goal", WEEKLY_GOAL_INVITATION, goalPayload("invite"), "weeklyGoals:declineWeeklyGoalInvitation", "Weekly goal invitation declined"],
    ["dismiss-weekly-goal", WEEKLY_GOAL_INVITATION, goalPayload("partner_locked"), "weeklyGoals:dismissWeeklyGoalInvitation", undefined],
    ["dismiss", WEEKLY_GOAL_DRAFT_EXPIRING, { goalId: "goal_1" }, "notifications:dismissNotification", undefined],
  ])("sends %s to the server and keeps the panel open", async (suffix, type, payload, endpoint, successMessage) => {
    const onClose = mount(notification(type, payload));
    await press(suffix);
    expect(state.calls).toHaveBeenCalledExactlyOnceWith(endpoint, { notificationId: "notif_1" });
    expect(state.success.mock.calls).toEqual(successMessage ? [[successMessage]] : []);
    expect(onClose).not.toHaveBeenCalled();
    expect(state.push).not.toHaveBeenCalled();
  });

  it.each([
    ["accept-friend", FRIEND_REQUEST, {}, "friends:acceptFriendRequestNotification"],
    ["accept-challenge", CHALLENGE_INVITE, challengePayload, "challenges:acceptChallengeFromNotification"],
    ["archive-completed-goal-themes", WEEKLY_GOAL_INVITATION, goalPayload("goal_completed_solo"), "weeklyGoals:archiveCompletedGoalThemesFromNotification"],
  ])("shows the server's reason when %s fails", async (suffix, type, payload, endpoint) => {
    state.results[endpoint] = new Error("Action unavailable");
    const onClose = mount(notification(type, payload));
    await press(suffix);
    expect(state.error).toHaveBeenCalledExactlyOnceWith("Action unavailable");
    expect(state.success).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(state.push).not.toHaveBeenCalled();
  });

  it("opens the goals page from an expiring draft notification", async () => {
    const onClose = mount(notification(WEEKLY_GOAL_DRAFT_EXPIRING, { goalId: "goal_1" }));
    await press("view-weekly-goal");
    expect(onClose).toHaveBeenCalledOnce();
    expect(state.push).toHaveBeenCalledExactlyOnceWith("/goals");
  });
});
