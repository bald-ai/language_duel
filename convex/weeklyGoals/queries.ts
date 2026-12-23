import type { QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { loadUsersById } from "../helpers/users";
import { loadWeeklyGoalSessionThemesByThemeIds } from "../helpers/weeklyGoalSnapshots";
import { getThemeItemCount } from "../../lib/themes/themeContent";
import { isThemeReadyForLanguage } from "../../lib/themes/languageVersions";
import { getLanguageName, type LearningLanguage } from "../../lib/languages";
import { calculateStartingLives } from "../../lib/limitedLives";
import { canAttachThemeToGoal } from "../../lib/themeAccess";
import {
  getEffectiveBigBossStatus,
  getEffectiveMiniBossStatus,
} from "../../lib/weeklyGoals";
import {
  buildGoalWithUsers,
  shouldIncludeGoal,
  sortGoalsByRecency,
} from "./readModels";
import {
  getEligibleThemeIdsForBoss,
  summarizeSessionItems,
} from "./bossWorkflows";
import {
  getWeeklyGoalPracticeSource,
  loadLiveWeeklyGoalPracticeThemes,
  loadSnapshotWeeklyGoalPracticeThemes,
  resolveWeeklyGoalPracticeThemeIds,
} from "./practiceThemes";
import {
  getGoalLanguage,
  getGoalLanguages,
  getGoalParticipantIds,
  isGoalParticipant,
} from "./participants";
import type { BossType, GoalWithUsers } from "./types";

export async function getVisibleGoalsForViewer(
  ctx: QueryCtx,
  userId: Id<"users">
): Promise<GoalWithUsers[]> {
  const now = Date.now();
  const goalsAsCreator = await ctx.db
    .query("weeklyGoals")
    .withIndex("by_creator", (q) => q.eq("creatorId", userId))
    .filter((q) =>
      q.or(
        q.eq(q.field("status"), "draft"),
        q.eq(q.field("status"), "locked"),
        q.eq(q.field("status"), "grace_period")
      )
    )
    .collect();
  const goalsAsPartner = await ctx.db
    .query("weeklyGoals")
    .withIndex("by_partner", (q) => q.eq("partnerId", userId))
    .filter((q) =>
      q.or(
        q.eq(q.field("status"), "draft"),
        q.eq(q.field("status"), "locked"),
        q.eq(q.field("status"), "grace_period")
      )
    )
    .collect();

  const visibleGoalsAsCreator = goalsAsCreator.filter((goal) =>
    shouldIncludeGoal(goal, now)
  );
  const visibleGoalsAsPartner = goalsAsPartner.filter((goal) =>
    shouldIncludeGoal(goal, now)
  );
  const usersById = await loadUsersById(
    ctx,
    [...visibleGoalsAsCreator, ...visibleGoalsAsPartner].flatMap(getGoalParticipantIds)
  );

  return sortGoalsByRecency([
    ...visibleGoalsAsCreator.map((goal) =>
      buildGoalWithUsers(goal, usersById, "creator", now)
    ),
    ...visibleGoalsAsPartner.map((goal) =>
      buildGoalWithUsers(goal, usersById, "partner", now)
    ),
  ]);
}

export async function getGoalForViewer(
  ctx: QueryCtx,
  userId: Id<"users">,
  goalId: Id<"weeklyGoals">
): Promise<GoalWithUsers | null> {
  const goal = await ctx.db.get(goalId);
  if (!goal) return null;

  const isCreator = goal.creatorId === userId;
  if (!isGoalParticipant(goal, userId)) return null;

  const now = Date.now();
  if (!shouldIncludeGoal(goal, now)) return null;

  const usersById = await loadUsersById(ctx, getGoalParticipantIds(goal));
  return buildGoalWithUsers(goal, usersById, isCreator ? "creator" : "partner", now);
}

export async function getBossLaunchPreviewForViewer(
  ctx: QueryCtx,
  userId: Id<"users">,
  goalId: Id<"weeklyGoals">,
  bossType: BossType
) {
  const goal = await ctx.db.get(goalId);
  if (!goal) return null;

  if (!isGoalParticipant(goal, userId)) return null;

  const now = Date.now();
  if (!shouldIncludeGoal(goal, now)) return null;

  const effectiveStatus =
    bossType === "mini"
      ? getEffectiveMiniBossStatus(goal, now)
      : getEffectiveBigBossStatus(goal, now);
  const eligibleThemeIds = getEligibleThemeIdsForBoss(goal, bossType);
  const themes = await loadWeeklyGoalSessionThemesByThemeIds(ctx, goal, eligibleThemeIds);
  const itemCount = themes.reduce((total, theme) => total + getThemeItemCount(theme), 0);
  const livesTotal = calculateStartingLives({
    bossType,
    themeCount: themes.length,
    miniBossDefeated: goal.miniBossStatus === "defeated",
  });

  return {
    mode: goal.mode,
    themeCount: themes.length,
    itemCount,
    livesTotal,
    selectedBossStatus: effectiveStatus,
  };
}

export async function getBossPracticeSessionForViewer(
  ctx: QueryCtx,
  userId: Id<"users">,
  soloPracticeSessionId: Id<"soloPracticeSessions">
) {
  const session = await ctx.db.get(soloPracticeSessionId);
  if (!session || session.userId !== userId) return null;

  if (session.sourceType !== "boss" && session.sourceType !== "spaced_repetition") {
    return null;
  }

  return {
    soloPracticeSessionId: session._id,
    sourceType: session.sourceType,
    spacedRepetitionStep: session.spacedRepetitionStep,
    language: session.language,
    sessionItems: session.sessionItems,
    themeSummary: summarizeSessionItems(session.sessionItems),
  };
}

export async function getWeeklyGoalPracticeThemesForViewer(
  ctx: QueryCtx,
  userId: Id<"users">,
  weeklyGoalId: Id<"weeklyGoals">,
  themeIds?: Id<"themes">[]
) {
  const goal = await ctx.db.get(weeklyGoalId);
  if (!goal) return null;

  if (!isGoalParticipant(goal, userId)) return null;

  const resolvedThemeIds = resolveWeeklyGoalPracticeThemeIds(goal, themeIds);
  if (!resolvedThemeIds.ok) return resolvedThemeIds;

  const source = getWeeklyGoalPracticeSource(goal);
  const loadedThemes =
    source === "live"
      ? await loadLiveWeeklyGoalPracticeThemes(ctx, goal, resolvedThemeIds.themeIds)
      : await loadSnapshotWeeklyGoalPracticeThemes(ctx, goal, resolvedThemeIds.themeIds);

  if (!loadedThemes.ok) return loadedThemes;

  const language = getGoalLanguage(goal, userId);
  const unready = loadedThemes.themes.find((theme) => !isThemeReadyForLanguage(theme, language));
  if (unready) {
    return {
      ok: false as const,
      message: `"${unready.name}" is not in ${getLanguageName(language)} yet. Add ${getLanguageName(language)} to the theme first.`,
    };
  }

  return {
    ok: true as const,
    weeklyGoalId,
    source,
    language,
    themes: loadedThemes.themes,
  };
}

/**
 * Goal themes that still miss a participant's language. Only a draft can have
 * them, because locking requires every theme in both languages.
 */
export async function getGoalLanguageGapsForViewer(
  ctx: QueryCtx,
  userId: Id<"users">,
  goalId: Id<"weeklyGoals">
): Promise<Array<{ themeId: Id<"themes">; missingLanguages: LearningLanguage[] }>> {
  const goal = await ctx.db.get(goalId);
  if (!goal || goal.status !== "draft" || !isGoalParticipant(goal, userId)) return [];

  const languages = getGoalLanguages(goal);
  const themes = await Promise.all(goal.themes.map(({ themeId }) => ctx.db.get(themeId)));
  return themes.flatMap((theme) => {
    if (!theme) return [];
    const missingLanguages = languages.filter(
      (language) => !isThemeReadyForLanguage(theme, language)
    );
    return missingLanguages.length > 0 ? [{ themeId: theme._id, missingLanguages }] : [];
  });
}

export async function getEligibleThemesForViewer(
  ctx: QueryCtx,
  userId: Id<"users">,
  goalId: Id<"weeklyGoals">
): Promise<Doc<"themes">[]> {
  const goal = await ctx.db.get(goalId);
  if (!goal) return [];

  if (!isGoalParticipant(goal, userId)) return [];

  const partnerId = goal.partnerId;
  const creatorThemes = await ctx.db
    .query("themes")
    .withIndex("by_owner", (q) => q.eq("ownerId", goal.creatorId))
    .collect();
  const partnerThemes = partnerId === undefined
    ? []
    : await ctx.db
        .query("themes")
        .withIndex("by_owner", (q) => q.eq("ownerId", partnerId))
        .collect();

  const existingThemeIds = new Set(goal.themes.map((theme) => theme.themeId));
  const themeMap = new Map<string, Doc<"themes">>();
  for (const theme of [...creatorThemes, ...partnerThemes]) {
    themeMap.set(String(theme._id), theme);
  }

  return Array.from(themeMap.values()).filter(
    (theme) =>
      !existingThemeIds.has(theme._id) &&
      canAttachThemeToGoal({ goal, theme })
  );
}
