import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { ConvexError } from "convex/values";
import type { SessionThemeInput } from "../../lib/sessionItems";
import { loadThemesByIds, toSessionThemeInput } from "./sessionItems";
import {
  collectThemeTtsStorageIds,
  deleteUnreferencedStorageIdsForTheme,
} from "./themeTtsStorage";

type CtxWithDb = QueryCtx | MutationCtx;
type WeeklyGoalThemeSnapshot = Doc<"weeklyGoalThemeSnapshots">;

export async function listWeeklyGoalThemeSnapshots(
  ctx: CtxWithDb,
  weeklyGoalId: Id<"weeklyGoals">
): Promise<WeeklyGoalThemeSnapshot[]> {
  return await ctx.db
    .query("weeklyGoalThemeSnapshots")
    .withIndex("by_weeklyGoal_order", (q) => q.eq("weeklyGoalId", weeklyGoalId))
    .collect();
}

export async function deleteWeeklyGoalThemeSnapshots(
  ctx: MutationCtx,
  weeklyGoalId: Id<"weeklyGoals">
): Promise<number> {
  const snapshots = await listWeeklyGoalThemeSnapshots(ctx, weeklyGoalId);
  const storageIdsByThemeId = new Map<Id<"themes">, Set<Id<"_storage">>>();

  for (const snapshot of snapshots) {
    const existingStorageIds =
      storageIdsByThemeId.get(snapshot.originalThemeId) ?? new Set<Id<"_storage">>();
    for (const storageId of collectThemeTtsStorageIds(snapshot)) {
      existingStorageIds.add(storageId);
    }
    storageIdsByThemeId.set(snapshot.originalThemeId, existingStorageIds);
    await ctx.db.delete(snapshot._id);
  }

  for (const [themeId, storageIds] of storageIdsByThemeId.entries()) {
    await deleteUnreferencedStorageIdsForTheme(
      ctx,
      themeId,
      storageIds,
      "[Theme TTS] Failed to delete snapshot orphan storage file:"
    );
  }
  return snapshots.length;
}

export async function createWeeklyGoalThemeSnapshots(
  ctx: MutationCtx,
  goal: Pick<Doc<"weeklyGoals">, "_id" | "themes">,
  lockedAt: number
): Promise<void> {
  const liveThemes = await Promise.all(
    goal.themes.map((goalTheme) => ctx.db.get(goalTheme.themeId))
  );

  const missingGoalTheme = goal.themes.find((_, index) => !liveThemes[index]);
  if (missingGoalTheme) {
    throw new ConvexError({
      code: "NOT_FOUND",
      message: `"${missingGoalTheme.themeName}" is no longer available. Remove it or add another theme before locking.`,
    });
  }

  for (const [order, theme] of liveThemes.entries()) {
    if (!theme) continue;

    await ctx.db.insert("weeklyGoalThemeSnapshots", {
      weeklyGoalId: goal._id,
      originalThemeId: theme._id,
      order,
      name: theme.name,
      description: theme.description,
      ...(theme.contentType === "word"
        ? { contentType: theme.contentType, wordType: theme.wordType, words: theme.words }
        : { contentType: theme.contentType, sentenceRounds: theme.sentenceRounds }),
      lockedAt,
      createdAt: lockedAt,
    });
  }
}

async function loadStrictWeeklyGoalSnapshotSessionThemesByThemeIds(
  ctx: CtxWithDb,
  goal: Pick<Doc<"weeklyGoals">, "_id">,
  themeIds: Id<"themes">[]
): Promise<SessionThemeInput[]> {
  const snapshots = await listWeeklyGoalThemeSnapshots(ctx, goal._id);
  const snapshotByOriginalThemeId = new Map(
    snapshots.map((snapshot) => [String(snapshot.originalThemeId), snapshot])
  );

  return themeIds.map((themeId) => {
    const snapshot = snapshotByOriginalThemeId.get(String(themeId));
    if (!snapshot) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Weekly goal snapshot is missing for a locked goal",
      });
    }
    return toSessionThemeInput(themeId, snapshot);
  });
}

export async function loadWeeklyGoalSessionThemesByThemeIds(
  ctx: CtxWithDb,
  goal: Pick<Doc<"weeklyGoals">, "_id" | "status">,
  themeIds: Id<"themes">[]
): Promise<SessionThemeInput[]> {
  if (goal.status === "draft") {
    return loadThemesByIds(ctx, themeIds);
  }

  return loadStrictWeeklyGoalSnapshotSessionThemesByThemeIds(ctx, goal, themeIds);
}
