import { describe, expect, it } from "vitest";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { declineWeeklyGoalInvitation } from "@/convex/weeklyGoals";
import { createAuthCtx, InMemoryDb } from "./testUtils/inMemoryDb";

type UserDoc = Pick<
  Doc<"users">,
  "_id" | "_creationTime" | "clerkId" | "email" | "name" | "imageUrl" | "nickname"
>;

type WeeklyGoalDoc = Pick<
  Doc<"weeklyGoals">,
  | "_id"
  | "_creationTime"
  | "creatorId"
  | "mode"
  | "partnerId"
  | "themes"
  | "creatorLocked"
  | "partnerLocked"
  | "miniBossStatus"
  | "bigBossStatus"
  | "status"
  | "createdAt"
  | "endDate"
  | "lockedAt"
>;

type NotificationDoc = Pick<
  Doc<"notifications">,
  | "_id"
  | "_creationTime"
  | "type"
  | "fromUserId"
  | "toUserId"
  | "status"
  | "payload"
  | "createdAt"
>;

type ChallengeDoc = Pick<Doc<"challenges">, "_id" | "_creationTime" | "weeklyGoalId">;
type DuelDoc = Pick<Doc<"duels">, "_id" | "_creationTime" | "weeklyGoalId">;
type SoloPracticeSessionDoc = Pick<
  Doc<"soloPracticeSessions">,
  "_id" | "_creationTime" | "weeklyGoalId"
>;
type WeeklyGoalThemeSnapshotDoc = Pick<
  Doc<"weeklyGoalThemeSnapshots">,
  "_id" | "_creationTime" | "weeklyGoalId" | "originalThemeId" | "order"
>;

class TestDb extends InMemoryDb {
  constructor(
    public users: UserDoc[],
    public weeklyGoals: WeeklyGoalDoc[],
    public notifications: NotificationDoc[],
    public challenges: ChallengeDoc[] = [],
    public weeklyGoalThemeSnapshots: WeeklyGoalThemeSnapshotDoc[] = [],
    public duels: DuelDoc[] = [],
    public soloPracticeSessions: SoloPracticeSessionDoc[] = []
  ) {
    super();
  }
}

function buildUser(overrides: Partial<UserDoc>): UserDoc {
  return {
    _id: "user_1" as Id<"users">,
    _creationTime: 1,
    clerkId: "clerk_1",
    email: "user@example.com",
    name: "User",
    imageUrl: "https://example.com/user.png",
    nickname: "User",
    ...overrides,
  };
}

function buildGoal(overrides: Partial<WeeklyGoalDoc> = {}): WeeklyGoalDoc {
  return {
    _id: "goal_1" as Id<"weeklyGoals">,
    _creationTime: 1,
    creatorId: "user_creator" as Id<"users">,
    mode: "shared",
    partnerId: "user_partner" as Id<"users">,
    themes: [
      {
        themeId: "theme_1" as Id<"themes">,
        themeName: "Theme 1",
        creatorCompleted: false,
        partnerCompleted: false,
      },
    ],
    creatorLocked: false,
    partnerLocked: false,
    miniBossStatus: "unavailable",
    bigBossStatus: "unavailable",
    status: "draft",
    createdAt: Date.now(),
    endDate: Date.now() + 5 * 24 * 60 * 60 * 1000,
    lockedAt: undefined,
    ...overrides,
  };
}

function buildNotification(overrides: Partial<NotificationDoc> = {}): NotificationDoc {
  return {
    _id: "notification_1" as Id<"notifications">,
    _creationTime: 1,
    type: "weekly_goal_invitation",
    fromUserId: "user_creator" as Id<"users">,
    toUserId: "user_partner" as Id<"users">,
    status: "pending",
    payload: {
      goalId: "goal_1" as Id<"weeklyGoals">,
      themeCount: 1,
      event: "invite",
    },
    createdAt: Date.now(),
    ...overrides,
  };
}

const declineWeeklyGoalInvitationHandler = (declineWeeklyGoalInvitation as unknown as {
  _handler: (
    ctx: unknown,
    args: { notificationId: Id<"notifications"> }
  ) => Promise<{ success: true }>;
})._handler;

describe("weeklyGoals declineWeeklyGoalInvitation", () => {
  it("lets the invitee decline a draft goal, keeps the in-app notification, and deletes the goal", async () => {
    const db = new TestDb(
      [
        buildUser({ _id: "user_creator" as Id<"users">, clerkId: "creator", nickname: "Creator" }),
        buildUser({ _id: "user_partner" as Id<"users">, clerkId: "partner", nickname: "Partner" }),
      ],
      [buildGoal()],
      [buildNotification()]
    );

    await declineWeeklyGoalInvitationHandler(
      createAuthCtx(db, "partner") as never,
      { notificationId: "notification_1" as Id<"notifications"> }
    );

    expect(db.weeklyGoals).toHaveLength(0);
    expect(db.notifications.find((n) => n._id === "notification_1")?.status).toBe("dismissed");
    expect(
      db.notifications.some(
        (n) =>
          n.toUserId === ("user_creator" as Id<"users">) &&
          n.type === "weekly_goal_invitation" &&
          n.status === "pending" &&
          (n.payload as { event?: string }).event === "declined"
      )
    ).toBe(true);
  });

  it("rejects decline when the caller is not the invitee", async () => {
    const db = new TestDb(
      [
        buildUser({ nickname: "Learner", _id: "user_creator" as Id<"users">, clerkId: "creator" }),
        buildUser({ nickname: "Learner", _id: "user_partner" as Id<"users">, clerkId: "partner" }),
      ],
      [buildGoal()],
      [buildNotification()]
    );

    await expect(
      declineWeeklyGoalInvitationHandler(
        createAuthCtx(db, "creator", {
          scheduler: { runAfter: async () => {} },
        }) as never,
        { notificationId: "notification_1" as Id<"notifications"> }
      )
    ).rejects.toThrow("Not authorized");
  });

  it("rejects decline when the goal is no longer editable", async () => {
    const db = new TestDb(
      [
        buildUser({ nickname: "Learner", _id: "user_creator" as Id<"users">, clerkId: "creator" }),
        buildUser({ nickname: "Learner", _id: "user_partner" as Id<"users">, clerkId: "partner" }),
      ],
      [buildGoal({ status: "locked", creatorLocked: true, partnerLocked: true, lockedAt: Date.now() })],
      [buildNotification()]
    );

    await expect(
      declineWeeklyGoalInvitationHandler(
        createAuthCtx(db, "partner", {
          scheduler: { runAfter: async () => {} },
        }) as never,
        { notificationId: "notification_1" as Id<"notifications"> }
      )
    ).rejects.toThrow("This invitation can no longer be declined");
  });

  it("rejects decline for solo goals", async () => {
    const db = new TestDb(
      [buildUser({ nickname: "Learner", _id: "user_creator" as Id<"users">, clerkId: "creator" })],
      [
        buildGoal({
          mode: "solo",
          partnerId: undefined,
          partnerLocked: undefined,
          themes: [
            {
              themeId: "theme_1" as Id<"themes">,
              themeName: "Theme 1",
              creatorCompleted: false,
            },
          ],
        }),
      ],
      [
        buildNotification({
          fromUserId: "user_creator" as Id<"users">,
          toUserId: "user_creator" as Id<"users">,
        }),
      ]
    );

    await expect(
      declineWeeklyGoalInvitationHandler(
        createAuthCtx(db, "creator") as never,
        { notificationId: "notification_1" as Id<"notifications"> }
      )
    ).rejects.toThrow("Solo goals do not have invitations");
  });

  it("dismisses the invite quietly when the goal was already deleted", async () => {
    const db = new TestDb(
      [
        buildUser({ nickname: "Learner", _id: "user_creator" as Id<"users">, clerkId: "creator" }),
        buildUser({ nickname: "Learner", _id: "user_partner" as Id<"users">, clerkId: "partner" }),
      ],
      [],
      [buildNotification()]
    );

    await expect(
      declineWeeklyGoalInvitationHandler(
        createAuthCtx(db, "partner") as never,
        { notificationId: "notification_1" as Id<"notifications"> }
      )
    ).resolves.toEqual({ success: true });

    expect(db.notifications.find((n) => n._id === "notification_1")?.status).toBe("dismissed");
    expect(db.notifications).toHaveLength(1);
  });
});
