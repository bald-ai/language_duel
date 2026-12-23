import { describe, expect, it } from "vitest";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  acceptFriendRequestNotification,
  rejectFriendRequestNotification,
} from "@/convex/friends";
import { createAuthCtx, InMemoryDb } from "./testUtils/inMemoryDb";

type UserDoc = Pick<Doc<"users">, "_id" | "_creationTime" | "clerkId" | "email">;
type FriendDoc = Pick<
  Doc<"friends">,
  "_id" | "_creationTime" | "userId" | "friendId" | "createdAt"
>;
type FriendRequestDoc = Pick<
  Doc<"friendRequests">,
  "_id" | "_creationTime" | "senderId" | "receiverId" | "status" | "createdAt"
>;
type NotificationDoc = Pick<
  Doc<"notifications">,
  "_id" | "_creationTime" | "type" | "fromUserId" | "toUserId" | "status" | "payload" | "createdAt"
>;


class TestDb extends InMemoryDb {
  public users: UserDoc[] = [];
  public friends: FriendDoc[] = [];
  public friendRequests: FriendRequestDoc[] = [];
  public notifications: NotificationDoc[] = [];
}

function userDoc(overrides: Partial<UserDoc>): UserDoc {
  return {
    _id: "user_1" as Id<"users">,
    _creationTime: Date.now(),
    clerkId: "clerk_1",
    email: "user@example.com",
    ...overrides,
  };
}

function friendRequestDoc(overrides: Partial<FriendRequestDoc> = {}): FriendRequestDoc {
  return {
    _id: "request_1" as Id<"friendRequests">,
    _creationTime: Date.now(),
    senderId: "user_2" as Id<"users">,
    receiverId: "user_1" as Id<"users">,
    status: "pending",
    createdAt: Date.now(),
    ...overrides,
  };
}

function notificationDoc(overrides: Partial<NotificationDoc> = {}): NotificationDoc {
  return {
    _id: "notification_1" as Id<"notifications">,
    _creationTime: Date.now(),
    type: "friend_request",
    fromUserId: "user_2" as Id<"users">,
    toUserId: "user_1" as Id<"users">,
    status: "pending",
    payload: { friendRequestId: "request_1" as Id<"friendRequests"> },
    createdAt: Date.now(),
    ...overrides,
  };
}

function createCtx(db: TestDb, clerkId = "clerk_1") {
  return createAuthCtx(db, clerkId);
}

const acceptNotificationHandler = (acceptFriendRequestNotification as unknown as {
  _handler: (
    ctx: unknown,
    args: { notificationId: Id<"notifications"> }
  ) => Promise<{ success: true }>;
})._handler;

const rejectNotificationHandler = (rejectFriendRequestNotification as unknown as {
  _handler: (
    ctx: unknown,
    args: { notificationId: Id<"notifications"> }
  ) => Promise<{ success: true }>;
})._handler;

describe("friend request notification resolution", () => {
  it("accepts a pending request and dismisses all related receiver notifications", async () => {
    const db = new TestDb();
    db.users.push(userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }));
    db.users.push(userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" }));
    db.friendRequests.push(friendRequestDoc());
    db.notifications.push(notificationDoc({ _id: "notification_1" as Id<"notifications"> }));
    db.notifications.push(
      notificationDoc({ _id: "notification_2" as Id<"notifications">, status: "read" })
    );

    const result = await acceptNotificationHandler(createCtx(db), {
      notificationId: "notification_1" as Id<"notifications">,
    });

    expect(result).toEqual({ success: true });
    expect(db.friendRequests[0].status).toBe("accepted");
    expect(db.friends).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userId: "user_1", friendId: "user_2" }),
        expect.objectContaining({ userId: "user_2", friendId: "user_1" }),
      ])
    );
    expect(db.notifications.every((notification) => notification.status === "dismissed")).toBe(true);
  });

  it("rejecting from a notification still requires the request to be pending", async () => {
    const db = new TestDb();
    db.users.push(userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }));
    db.friendRequests.push(friendRequestDoc({ status: "accepted" }));
    db.notifications.push(notificationDoc());

    await expect(
      rejectNotificationHandler(createCtx(db), {
        notificationId: "notification_1" as Id<"notifications">,
      })
    ).rejects.toThrow("Friend request is no longer pending");

    expect(db.friendRequests[0].status).toBe("accepted");
    expect(db.notifications[0].status).toBe("pending");
  });

  it("accept and reject notification handlers reject wrong users", async () => {
    const db = new TestDb();
    db.users.push(userDoc({ _id: "user_1" as Id<"users">, clerkId: "clerk_1" }));
    db.users.push(userDoc({ _id: "user_2" as Id<"users">, clerkId: "clerk_2" }));
    db.users.push(userDoc({ _id: "user_3" as Id<"users">, clerkId: "clerk_3" }));
    db.friendRequests.push(friendRequestDoc());
    db.notifications.push(notificationDoc());

    await expect(
      acceptNotificationHandler(createCtx(db, "clerk_2"), {
        notificationId: "notification_1" as Id<"notifications">,
      })
    ).rejects.toThrow("Not authorized");

    await expect(
      rejectNotificationHandler(createCtx(db, "clerk_3"), {
        notificationId: "notification_1" as Id<"notifications">,
      })
    ).rejects.toThrow("Not authorized");
  });
});
