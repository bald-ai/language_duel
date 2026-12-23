import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type CtxWithDb = QueryCtx | MutationCtx;
type RowWithOptionalTts = { ttsStorageId?: Id<"_storage"> };

function collectTtsStorageIds(
  rows: RowWithOptionalTts[]
): Set<Id<"_storage">> {
  const storageIds = new Set<Id<"_storage">>();

  for (const row of rows) {
    if (row.ttsStorageId) {
      storageIds.add(row.ttsStorageId);
    }
  }

  return storageIds;
}

/** Word themes keep audio on `words`, sentence themes on `sentenceRounds`. */
export function collectThemeTtsStorageIds(
  content: Doc<"themes"> | Doc<"weeklyGoalThemeSnapshots">
): Set<Id<"_storage">> {
  return collectTtsStorageIds(
    content.contentType === "word" ? content.words : content.sentenceRounds
  );
}

export async function getSnapshotReferencedStorageIdsForTheme(
  ctx: CtxWithDb,
  themeId: Id<"themes">
): Promise<Set<Id<"_storage">>> {
  const snapshots = await ctx.db
    .query("weeklyGoalThemeSnapshots")
    .withIndex("by_originalTheme", (q) => q.eq("originalThemeId", themeId))
    .collect();

  return new Set(snapshots.flatMap((snapshot) => [...collectThemeTtsStorageIds(snapshot)]));
}

async function getActiveReferencedStorageIdsForTheme(
  ctx: CtxWithDb,
  themeId: Id<"themes">
): Promise<Set<Id<"_storage">>> {
  const referencedStorageIds = await getSnapshotReferencedStorageIdsForTheme(
    ctx,
    themeId
  );
  const liveTheme = await ctx.db.get(themeId);

  if (!liveTheme) return referencedStorageIds;
  return new Set([...referencedStorageIds, ...collectThemeTtsStorageIds(liveTheme)]);
}

async function deleteStorageIdsSafely(
  ctx: MutationCtx,
  storageIds: Iterable<Id<"_storage">>,
  errorLabel: string
): Promise<void> {
  await Promise.all(
    Array.from(new Set(storageIds), async (storageId) => {
      try {
        await ctx.storage.delete(storageId);
      } catch (error) {
        console.error(errorLabel, storageId, error);
      }
    })
  );
}

export async function deleteUnreferencedStorageIdsForTheme(
  ctx: MutationCtx,
  themeId: Id<"themes">,
  candidateStorageIds: Iterable<Id<"_storage">>,
  errorLabel: string
): Promise<void> {
  const uniqueCandidateStorageIds = Array.from(new Set(candidateStorageIds));
  if (uniqueCandidateStorageIds.length === 0) {
    return;
  }

  const referencedStorageIds = await getActiveReferencedStorageIdsForTheme(
    ctx,
    themeId
  );
  const deletableStorageIds = uniqueCandidateStorageIds.filter(
    (storageId) => !referencedStorageIds.has(storageId)
  );

  await deleteStorageIdsSafely(ctx, deletableStorageIds, errorLabel);
}

/**
 * After a content edit (words or sentence rounds), delete the storage files
 * that the new content no longer references — unless a locked weekly-goal
 * snapshot of this theme still points at them.
 */
export async function cleanupThemeTtsAfterContentUpdate(
  ctx: MutationCtx,
  themeId: Id<"themes">,
  previousRows: RowWithOptionalTts[],
  nextRows: RowWithOptionalTts[]
) {
  const previousStorageIds = collectTtsStorageIds(previousRows);
  const nextStorageIds = collectTtsStorageIds(nextRows);

  const staleStorageIds = [...previousStorageIds].filter((id) => !nextStorageIds.has(id));
  if (staleStorageIds.length === 0) {
    return;
  }

  const snapshotReferencedStorageIds = await getSnapshotReferencedStorageIdsForTheme(
    ctx,
    themeId
  );
  const deletableStorageIds = staleStorageIds.filter(
    (storageId) => !snapshotReferencedStorageIds.has(storageId)
  );

  await deleteStorageIdsSafely(
    ctx,
    deletableStorageIds,
    "[Theme TTS] Failed to delete stale storage file:"
  );
}
