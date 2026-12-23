import { describe, expect, it, vi } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import { handleCreateSoloGoal } from "@/convex/weeklyGoals/createGoal";
import { createAuthCtx, createIndexedQuery } from "./testUtils/inMemoryDb";

const userId = "creator" as Id<"users">;

function createSoloGoal(existingGoals: Record<string, unknown>[]) {
  const goals = existingGoals.map((goal, index) => ({
    _id: `goal_${index}`,
    creatorId: userId,
    mode: "solo",
    bigBossStatus: "unavailable",
    ...goal,
  }));
  const insert = vi.fn(async (_table: string, _goal: Record<string, unknown>) => "new_goal");
  const db = {
    query: (table: string) =>
      table === "users"
        ? createIndexedQuery([{ _id: userId, clerkId: "clerk" }])
        : createIndexedQuery(goals),
    insert,
  };
  return { insert, result: handleCreateSoloGoal(createAuthCtx(db, "clerk") as never) };
}

describe("solo goal creation", () => {
  it("creates a draft when earlier solo goals are finished", async () => {
    const { insert, result } = createSoloGoal([{ status: "completed" }]);

    await expect(result).resolves.toBe("new_goal");
    expect(insert).toHaveBeenCalledExactlyOnceWith(
      "weeklyGoals",
      expect.objectContaining({ creatorId: userId, mode: "solo", status: "draft", themes: [] })
    );
  });

  it("tells the user why a second active solo goal is refused", async () => {
    const { insert, result } = createSoloGoal([{ status: "draft" }]);

    // Only structured error data reaches the browser in production.
    await expect(result).rejects.toMatchObject({
      data: { code: "INVALID_STATE", message: "You already have an active solo goal" },
    });
    expect(insert).not.toHaveBeenCalled();
  });
});
