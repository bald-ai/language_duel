import type { Id, Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { ConvexError } from "convex/values";
import { canEditTheme } from "../../lib/themeAccess";
import { loadFriendshipsBetweenUsers } from "./relationshipPolicy";

type CtxWithDb = QueryCtx | MutationCtx;

async function requireTheme(ctx: CtxWithDb, themeId: Id<"themes">): Promise<Doc<"themes">> {
  const theme = await ctx.db.get(themeId);
  if (!theme) throw new ConvexError({ code: "NOT_FOUND", message: "Theme not found" });
  return theme;
}

export async function requireThemeOwner(
  ctx: CtxWithDb,
  themeId: Id<"themes">,
  userId: Id<"users">,
  message: string
): Promise<Doc<"themes">> {
  const theme = await requireTheme(ctx, themeId);
  if (theme.ownerId !== userId) throw new ConvexError({ code: "NOT_AUTHORIZED", message });
  return theme;
}

export async function canUserEditTheme(
  ctx: CtxWithDb,
  theme: Doc<"themes">,
  userId: Id<"users">
): Promise<boolean> {
  const friendships = await loadFriendshipsBetweenUsers(ctx, userId, theme.ownerId);
  return canEditTheme(userId, theme, friendships);
}

export async function requireThemeEditor(
  ctx: CtxWithDb,
  themeId: Id<"themes">,
  userId: Id<"users">
): Promise<Doc<"themes">> {
  const theme = await requireTheme(ctx, themeId);
  if (!(await canUserEditTheme(ctx, theme, userId))) {
    throw new ConvexError({ code: "NOT_AUTHORIZED", message: "You don't have permission to edit this theme" });
  }
  return theme;
}
