import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { ConvexError } from "convex/values";
import { getThemeItems } from "../../lib/themes/languageVersions";
import type { SessionThemeInput } from "../../lib/sessionItems";
import { loadThemesByIds } from "./sessionItems";
import {
  collectTtsStorageIds,
  deleteUnreferencedStorageIdsForTheme,
} from "./themeTtsStorage";

type CtxWithDb = QueryCtx | MutationCtx;
type WeeklyGoalThemeSnapshot = Doc<"weeklyGoalThemeSnapshots">;

export async function listWeeklyGoalThemeSnapshots(
  ctx: CtxWithDb,
  weeklyGoalId: Id<"weeklyGoals">
): Promise<WeeklyGoalThemeSnapshot[]> {
  const snapshots = await ctx.db
    .query("weeklyGoalThemeSnapshots")
    .withIndex("by_weeklyGoal_order", (q) => q.eq("weeklyGoalId", weeklyGoalId))
    .collect();

  return [...snapshots].sort((left, right) => left.order - right.order);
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
    const snapshotStorageIds = collectTtsStorageIds(getThemeItems(snapshot));
    for (const storageId of snapshotStorageIds) {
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

/** The live themes behind a goal, in goal order. Throws when one was deleted. */
export async function loadLiveGoalThemes(
  ctx: CtxWithDb,
  goal: Pick<Doc<"weeklyGoals">, "themes">
): Promise<Doc<"themes">[]> {
  return Promise.all(
    goal.themes.map(async ({ themeId, themeName }) => {
      const theme = await ctx.db.get(themeId);
      if (!theme) {
        throw new ConvexError({
          code: "NOT_FOUND",
          message: `"${themeName}" is no longer available. Remove it or add another theme before locking.`,
        });
      }
      return theme;
    })
  );
}

export async function createWeeklyGoalThemeSnapshots(
  ctx: MutationCtx,
  goal: Pick<Doc<"weeklyGoals">, "_id" | "themes">,
  lockedAt: number
): Promise<void> {
  const liveThemes = await loadLiveGoalThemes(ctx, goal);

  for (const [index, theme] of liveThemes.entries()) {
    if (theme.contentType === "word") {
      await ctx.db.insert("weeklyGoalThemeSnapshots", {
        weeklyGoalId: goal._id,
        originalThemeId: theme._id,
        order: index,
        name: theme.name,
        description: theme.description,
        contentType: theme.contentType,
        wordType: theme.wordType,
        words: theme.words,
        lockedAt,
        createdAt: lockedAt,
      });
    } else {
      await ctx.db.insert("weeklyGoalThemeSnapshots", {
        weeklyGoalId: goal._id,
        originalThemeId: theme._id,
        order: index,
        name: theme.name,
        description: theme.description,
        contentType: theme.contentType,
        sentenceRounds: theme.sentenceRounds,
        lockedAt,
        createdAt: lockedAt,
      });
    }
  }
}

export function weeklyGoalSnapshotToSessionTheme(
  snapshot: WeeklyGoalThemeSnapshot
): SessionThemeInput {
  if (snapshot.contentType === "word") {
    return {
      _id: snapshot.originalThemeId,
      name: snapshot.name,
      contentType: snapshot.contentType,
      words: snapshot.words,
    };
  }
  return {
    _id: snapshot.originalThemeId,
    name: snapshot.name,
    contentType: snapshot.contentType,
    sentenceRounds: snapshot.sentenceRounds,
  };
}

export async function loadLiveWeeklyGoalSessionThemesByThemeIds(
  ctx: CtxWithDb,
  themeIds: Id<"themes">[]
): Promise<SessionThemeInput[]> {
  return loadThemesByIds(ctx, themeIds);
}

export async function loadStrictWeeklyGoalSnapshotSessionThemesByThemeIds(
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
    return weeklyGoalSnapshotToSessionTheme(snapshot);
  });
}

export async function loadWeeklyGoalSessionThemesByThemeIds(
  ctx: CtxWithDb,
  goal: Pick<Doc<"weeklyGoals">, "_id" | "status">,
  themeIds: Id<"themes">[]
): Promise<SessionThemeInput[]> {
  if (goal.status === "draft") {
    return loadLiveWeeklyGoalSessionThemesByThemeIds(ctx, themeIds);
  }

  return loadStrictWeeklyGoalSnapshotSessionThemesByThemeIds(ctx, goal, themeIds);
}
