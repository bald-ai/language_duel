import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { ConvexError } from "convex/values";
import {
  summarizeThemeNames,
  type SessionItem,
  type SessionThemeInput,
} from "../../lib/sessionItems";

type CtxWithDb = QueryCtx | MutationCtx;

export function summarizeSessionItems(sessionItems: SessionItem[]): string {
  return summarizeThemeNames(
    Array.from(new Set(sessionItems.map((item) => item.themeName)))
  );
}

export async function loadThemesByIds(
  ctx: CtxWithDb,
  themeIds: Id<"themes">[]
): Promise<SessionThemeInput[]> {
  const orderedIds = Array.from(new Set(themeIds));
  const themes = await Promise.all(orderedIds.map((themeId) => ctx.db.get(themeId)));
  return themes.flatMap((theme) => (theme ? [toSessionThemeInput(theme._id, theme)] : []));
}

/** Keep only what a session needs from a live theme or a locked goal snapshot. */
export function toSessionThemeInput(
  themeId: Id<"themes">,
  content: Doc<"themes"> | Doc<"weeklyGoalThemeSnapshots">
): SessionThemeInput {
  return content.contentType === "word"
    ? { _id: themeId, name: content.name, contentType: "word", words: content.words }
    : {
        _id: themeId,
        name: content.name,
        contentType: "sentence",
        sentenceRounds: content.sentenceRounds,
      };
}

export function getSessionItems(
  session: Pick<Doc<"duels"> | Doc<"soloPracticeSessions">, "sessionItems">
): SessionItem[] {
  if (!session.sessionItems || session.sessionItems.length === 0) {
    throw new ConvexError({ code: "INTERNAL_ERROR", message: "Session is missing content" });
  }
  return session.sessionItems;
}
