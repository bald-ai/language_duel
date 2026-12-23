import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import {
  collectThemeTtsStorageIds,
  getSnapshotReferencedStorageIdsForTheme,
} from "../helpers/themeTtsStorage";
import { canUserEditTheme } from "../helpers/permissions";
import { loadThemeWithViewerAccess } from "../helpers/themeAccess";

export async function loadThemeForStoredTtsEditor(
  ctx: QueryCtx,
  args: { themeId: Id<"themes">; viewerId: Id<"users"> }
): Promise<Doc<"themes"> | null> {
  const theme = await ctx.db.get(args.themeId);
  if (!theme) return null;

  return (await canUserEditTheme(ctx, theme, args.viewerId)) ? theme : null;
}

export async function loadTtsStorageUrlForViewer(
  ctx: QueryCtx,
  args: { storageId: Id<"_storage">; themeId: Id<"themes">; viewerId: Id<"users"> }
): Promise<string | null> {
  const theme = await loadThemeWithViewerAccess(ctx, args.viewerId, args.themeId);
  if (!theme) return null;

  if (!collectThemeTtsStorageIds(theme).has(args.storageId)) {
    const snapshotStorageIds = await getSnapshotReferencedStorageIdsForTheme(
      ctx,
      args.themeId
    );
    if (!snapshotStorageIds.has(args.storageId)) {
      return null;
    }
  }

  return ctx.storage.getUrl(args.storageId);
}
