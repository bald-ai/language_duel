/**
 * Own-words challenges: a PvP duel where each player brings their own language
 * and themes. The challenger sends theirs with the invite, the friend picks theirs
 * when accepting. Declining, cancelling and expiry work like any other challenge
 * (convex/challenges.ts).
 */

import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import {
  getAuthenticatedUser,
  getAuthenticatedUserOrNull,
  getChallengeParticipant,
} from "./helpers/auth";
import {
  assertRespondableByOpponent,
  rejectExpiredChallenge,
  requireFriendToChallenge,
} from "./helpers/challengeRules";
import { requireThemesReadyForLanguage } from "./helpers/languageReadiness";
import { buildOwnWordsDuelSession } from "./helpers/ownWordsDuelSession";
import { resolveAccessibleThemes } from "./helpers/resolveAccessibleThemes";
import { buildChallengeInvite } from "./helpers/sessionCreation";
import { loadThemesByIds } from "./helpers/sessionItems";
import { toUserSummary } from "./helpers/userSummary";
import {
  createChallengeInviteNotificationAndEmail,
  dismissChallengeInviteNotificationsByChallengeId,
} from "./notificationHelpers";
import { duelDifficultyPresetValidator, learningLanguageValidator } from "./schema";
import { countThemeRounds } from "../lib/duel/ownWords";
import { resolveLearningLanguage } from "../lib/languages";
import { summarizeThemes } from "../lib/sessionItems";
import { isThemeReadyForLanguage } from "../lib/themes/languageVersions";

export const createOwnWordsChallenge = mutation({
  args: {
    opponentId: v.id("users"),
    language: learningLanguageValidator,
    themeIds: v.array(v.id("themes")),
    duelDifficultyPreset: duelDifficultyPresetValidator,
  },
  handler: async (ctx, { opponentId, language, themeIds, duelDifficultyPreset }) => {
    const { user: challenger } = await getAuthenticatedUser(ctx);
    const opponent = await requireFriendToChallenge(ctx, challenger._id, opponentId);
    const themes = await resolveAccessibleThemes(ctx, challenger._id, themeIds);
    requireThemesReadyForLanguage(themes, language);

    const invite = {
      ...buildChallengeInvite({
        challengerId: challenger._id,
        opponentId,
        themeIds: themes.map((theme) => theme._id),
        // The friend's language is a suggestion until they pick their words.
        languages: { challenger: language, opponent: resolveLearningLanguage(opponent) },
        sourceType: "normal",
        duelDifficultyPreset,
        duelMode: "pvp",
        createdAt: Date.now(),
      }),
      ownWords: true as const,
    };
    const challengeId = await ctx.db.insert("challenges", invite);

    await createChallengeInviteNotificationAndEmail(ctx, {
      challengeId,
      challengerId: invite.challengerId,
      opponentId: invite.opponentId,
      themeName: summarizeThemes(themes),
      languages: invite.languages,
      duelDifficultyPreset: invite.duelDifficultyPreset,
      duelMode: invite.duelMode,
      ownWords: invite.ownWords,
      createdAt: invite.createdAt,
    });

    return challengeId;
  },
});

/** What the friend is told about a challenge while they pick their words. */
async function buildInvite(ctx: QueryCtx, challenge: Doc<"challenges">) {
  const [challenger, themes] = await Promise.all([
    ctx.db.get(challenge.challengerId),
    loadThemesByIds(ctx, challenge.themeIds),
  ]);
  const { challenger: challengerLanguage, opponent: suggestedLanguage } = challenge.languages;
  return {
    challengeId: challenge._id,
    challenger: toUserSummary(challenger),
    challengerLanguage,
    challengerThemeNames: themes.map((theme) => theme.name),
    challengerRounds: countThemeRounds(themes),
    // A theme can be deleted or get new words after the invite was sent.
    isChallengerReady:
      themes.length > 0 &&
      themes.every((theme) => isThemeReadyForLanguage(theme, challengerLanguage)),
    suggestedLanguage,
    duelDifficultyPreset: challenge.duelDifficultyPreset,
  };
}

/** Own-words challenges waiting for the viewer to pick their words. */
export const getPendingOwnWordsInvites = query({
  args: {},
  handler: async (ctx) => {
    const auth = await getAuthenticatedUserOrNull(ctx);
    if (!auth) return [];

    const pending = await ctx.db
      .query("challenges")
      .withIndex("by_opponent_status", (q) =>
        q.eq("opponentId", auth.user._id).eq("status", "pending")
      )
      .collect();
    return await Promise.all(
      pending.filter((challenge) => challenge.ownWords).map((challenge) => buildInvite(ctx, challenge))
    );
  },
});

export const acceptOwnWordsChallenge = mutation({
  args: {
    challengeId: v.id("challenges"),
    language: learningLanguageValidator,
    themeIds: v.array(v.id("themes")),
  },
  handler: async (ctx, { challengeId, language, themeIds }): Promise<{ duelId: Id<"duels"> }> => {
    const { challenge, user } = await getChallengeParticipant(ctx, challengeId);
    assertRespondableByOpponent(challenge, user._id);
    const now = Date.now();
    rejectExpiredChallenge(challenge, now);
    if (!challenge.ownWords) {
      throw new ConvexError({
        code: "INVALID_STATE",
        message: "Both players answer the same words in this challenge",
      });
    }

    const challengerThemes = await loadThemesByIds(ctx, challenge.themeIds);
    if (challengerThemes.length === 0) {
      throw new ConvexError({
        code: "INVALID_STATE",
        message: "Your friend's themes are gone. Ask them for a new challenge.",
      });
    }
    const opponentThemes = await resolveAccessibleThemes(ctx, user._id, themeIds);
    const languages = { challenger: challenge.languages.challenger, opponent: language };

    const duelId = await ctx.db.insert(
      "duels",
      buildOwnWordsDuelSession({
        challengeId,
        challengerId: challenge.challengerId,
        opponentId: challenge.opponentId,
        challengerThemes,
        opponentThemes,
        languages,
        duelDifficultyPreset: challenge.duelDifficultyPreset,
        createdAt: now,
      })
    );
    await ctx.db.patch(challengeId, {
      status: "accepted",
      languages,
      opponentThemeIds: opponentThemes.map((theme) => theme._id),
      acceptedAt: now,
      resolvedAt: now,
      duelId,
    });
    await dismissChallengeInviteNotificationsByChallengeId(ctx, challengeId, [challenge.opponentId]);
    return { duelId };
  },
});
