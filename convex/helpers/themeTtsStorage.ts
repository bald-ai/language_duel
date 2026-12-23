import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { LEARNING_LANGUAGES } from "../../lib/languages";
import { getThemeItems, type LanguageVersions } from "../../lib/themes/languageVersions";

type CtxWithDb = QueryCtx | MutationCtx;
type ItemWithRecordings = {
  versions: LanguageVersions<{ ttsStorageId?: Id<"_storage"> }>;
};

/** Every recording on these theme items, in every language. */
export function collectTtsStorageIds(
  items: readonly ItemWithRecordings[]
): Set<Id<"_storage">> {
  const storageIds = new Set<Id<"_storage">>();

  for (const item of items) {
    for (const language of LEARNING_LANGUAGES) {
      const storageId = item.versions[language]?.ttsStorageId;
      if (storageId) storageIds.add(storageId);
    }
  }

  return storageIds;
}

export async function getSnapshotReferencedStorageIdsForTheme(
  ctx: CtxWithDb,
  themeId: Id<"themes">
): Promise<Set<Id<"_storage">>> {
  const snapshots = await ctx.db
    .query("weeklyGoalThemeSnapshots")
    .withIndex("by_originalTheme", (q) => q.eq("originalThemeId", themeId))
    .collect();

  const referencedStorageIds = new Set<Id<"_storage">>();

  for (const snapshot of snapshots) {
    for (const storageId of collectTtsStorageIds(getThemeItems(snapshot))) {
      referencedStorageIds.add(storageId);
    }
  }

  return referencedStorageIds;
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

  if (liveTheme) {
    for (const storageId of collectTtsStorageIds(getThemeItems(liveTheme))) {
      referencedStorageIds.add(storageId);
    }
  }

  return referencedStorageIds;
}

export async function deleteStorageIdsSafely(
  ctx: MutationCtx,
  storageIds: Iterable<Id<"_storage">>,
  errorLabel: string
): Promise<void> {
  const uniqueStorageIds = Array.from(new Set(storageIds));
  if (uniqueStorageIds.length === 0) {
    return;
  }

  await Promise.all(
    uniqueStorageIds.map(async (storageId) => {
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
