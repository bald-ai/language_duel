import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_NOTIFICATION_PREFS } from "@/lib/notificationPreferences";
import { useNotificationSettings } from "@/app/settings/notifications/hooks/useNotificationSettings";

const preferencesMock = vi.fn();
const currentUserMock = vi.fn();
const updatePreferencesMutationMock = vi.fn();
const toastErrorMock = vi.fn();

vi.mock("convex/react", () => ({
  useQuery: (query: string, args?: unknown) => {
    if (query === "getCurrentUser") return currentUserMock();
    return args === "skip" ? undefined : preferencesMock();
  },
  useMutation: () => updatePreferencesMutationMock,
}));

vi.mock("@/convex/_generated/api", () => ({
  api: {
    users: { getCurrentUser: "getCurrentUser" },
    notificationPreferences: {
      getMyNotificationPreferences: "getMyNotificationPreferences",
      updateNotificationPreferences: "updateNotificationPreferences",
    },
  },
}));

vi.mock("sonner", () => ({
  toast: {
    error: (...args: unknown[]) => toastErrorMock(...args),
  },
}));

describe("useNotificationSettings", () => {
  beforeEach(() => {
    preferencesMock.mockReset();
    currentUserMock.mockReset().mockReturnValue({ _id: "user_1" });
    updatePreferencesMutationMock.mockReset();
    toastErrorMock.mockClear();
  });

  // The server refuses this read without a signed-in user, which would replace the page with an error.
  it.each([undefined, null])("keeps loading without asking for preferences while the user is %s", (currentUser) => {
    currentUserMock.mockReturnValue(currentUser);
    preferencesMock.mockImplementation(() => {
      throw new Error("Unauthorized");
    });

    const { result } = renderHook(() => useNotificationSettings());

    expect(result.current.isLoading).toBe(true);
    expect(preferencesMock).not.toHaveBeenCalled();
  });

  it("surfaces save failures with a toast", async () => {
    preferencesMock.mockReturnValue(DEFAULT_NOTIFICATION_PREFS);
    updatePreferencesMutationMock.mockRejectedValue(new Error("Invalid reminder offset"));

    const { result } = renderHook(() => useNotificationSettings());

    await act(async () => {
      await result.current.updatePrefs({ weeklyGoalReminder1OffsetMinutes: -1 });
    });

    expect(toastErrorMock).toHaveBeenCalledWith("Invalid reminder offset");
  });

  it("fills missing preference fields from defaults", () => {
    preferencesMock.mockReturnValue({
      weeklyGoalEmailsEnabled: false,
      weeklyGoalReminder1OffsetMinutes: 777,
    });

    const { result } = renderHook(() => useNotificationSettings());

    expect(result.current.prefs.weeklyGoalEmailsEnabled).toBe(false);
    expect(result.current.prefs.weeklyGoalReminder1OffsetMinutes).toBe(777);
    expect(result.current.prefs.challengeInviteEmailsEnabled).toBe(
      DEFAULT_NOTIFICATION_PREFS.challengeInviteEmailsEnabled
    );
    expect(result.current.prefs.weeklyGoalReminder2OffsetMinutes).toBe(
      DEFAULT_NOTIFICATION_PREFS.weeklyGoalReminder2OffsetMinutes
    );
  });
});
