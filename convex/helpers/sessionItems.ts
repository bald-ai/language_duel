import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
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

/** The part of a theme a session needs: its identity and its items. */
export function toSessionThemeInput(theme: Doc<"themes">): SessionThemeInput {
  const identity = { _id: theme._id, name: theme.name };
  return theme.contentType === "word"
    ? { ...identity, contentType: theme.contentType, words: theme.words }
    : { ...identity, contentType: theme.contentType, sentenceRounds: theme.sentenceRounds };
}

export async function loadThemesByIds(
  ctx: CtxWithDb,
  themeIds: Id<"themes">[]
): Promise<SessionThemeInput[]> {
  const seen = new Set<string>();
  const orderedIds = themeIds.filter((themeId) => {
    const key = String(themeId);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const themes = await Promise.all(orderedIds.map((themeId) => ctx.db.get(themeId)));
  return themes.flatMap((theme) => (theme ? [toSessionThemeInput(theme)] : []));
}
