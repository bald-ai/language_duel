/**
 * Hint system mutations for duels.
 */

import { mutation } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { ConvexError, v } from "convex/values";
import {
  getDuelParticipant,
  getOtherRole,
  hasPlayerAnswered,
  type PlayerRole,
} from "./helpers/auth";
import {
  HINT_TIME_BONUS_MS,
} from "./constants";
import { PVP_HINT_ELIMINATION_PICKS } from "../lib/hintPool/constants";
import { isOwnWordsDuel } from "../lib/duel/decks";
import type { LearningLanguage } from "../lib/languages";
import { shuffleArray } from "./helpers/shuffle";
import { assertDuelMode } from "./rules/duelModeGuards";
import { getDuelQuestionOrThrow, requireWordDuelQuestion } from "./rules/duelScoringRules";

// ===========================================
// Duel Hint System
// ===========================================

export const requestHint = mutation({
  args: { duelId: v.id("duels") },
  handler: async (ctx, { duelId }) => {
    const { duel, playerRole } = await getDuelParticipant(ctx, duelId);
    assertDuelMode(duel, "pvp", "requestHint");
    const otherRole = getOtherRole(playerRole);

    if (duel.status !== "active") {
      throw new ConvexError({ code: "DUEL_NOT_ACTIVE", message: "Duel is not active" });
    }

    const hasAnswered = hasPlayerAnswered(duel, playerRole);
    const opponentHasAnswered = hasPlayerAnswered(duel, otherRole);

    // Can only request hint if: you haven't answered, opponent has answered, no hint already requested
    if (hasAnswered) throw new ConvexError({ code: "INVALID_STATE", message: "You already answered" });
    if (!opponentHasAnswered) throw new ConvexError({ code: "OPPONENT_NOT_ANSWERED", message: "Opponent hasn't answered yet" });
    if (duel.hintRequestedBy) throw new ConvexError({ code: "HINT_ALREADY_REQUESTED", message: "Hint already requested" });

    await ctx.db.patch(duelId, { hintRequestedBy: playerRole });
  },
});

export const acceptHint = mutation({
  args: { duelId: v.id("duels") },
  handler: async (ctx, { duelId }) => {
    const { duel, playerRole } = await getDuelParticipant(ctx, duelId);
    assertDuelMode(duel, "pvp", "acceptHint");
    const otherRole = getOtherRole(playerRole);

    if (duel.status !== "active") {
      throw new ConvexError({ code: "DUEL_NOT_ACTIVE", message: "Duel is not active" });
    }

    // Can only accept hint if: you have answered and the OTHER player requested a hint
    const hasAnswered = hasPlayerAnswered(duel, playerRole);
    if (!hasAnswered) throw new ConvexError({ code: "INVALID_STATE", message: "You haven't answered yet" });

    // Check that the other player requested a hint
    if (duel.hintRequestedBy !== otherRole) throw new ConvexError({ code: "INVALID_STATE", message: "No hint request from opponent" });
    if (duel.hintAccepted) throw new ConvexError({ code: "INVALID_STATE", message: "Hint already accepted" });

    const now = Date.now();
    const currentStart =
      typeof duel.questionStartTime === "number" ? duel.questionStartTime : now;
    // Add time bonus by shifting start time forward
    const bumpedStart = currentStart + HINT_TIME_BONUS_MS;

    if (isOwnWordsDuel(duel)) {
      // The helper must not see the requester's options, because the answers are
      // not theirs to know yet. The game removes the options, so nobody has to
      // wait and the timer keeps running.
      await ctx.db.patch(duelId, {
        hintAccepted: true,
        questionStartTime: bumpedStart,
        currentQuestionHintEffects: {
          [duel.languages[otherRole]]: { eliminatedOptions: pickWrongOptions(duel, otherRole) },
        },
      });
      return;
    }

    await ctx.db.patch(duelId, {
      hintAccepted: true,
      // Pause the question timer while hint is being provided
      questionTimerPausedAt: now,
      questionTimerPausedBy: playerRole,
      // Give requester time bonus
      questionStartTime: bumpedStart,
    });
  },
});

export const eliminateOption = mutation({
  args: {
    duelId: v.id("duels"),
    option: v.string(),
  },
  handler: async (ctx, { duelId, option }) => {
    const { duel, playerRole } = await getDuelParticipant(ctx, duelId);
    assertDuelMode(duel, "pvp", "eliminateOption");
    if (isOwnWordsDuel(duel)) {
      throw new ConvexError({
        code: "HINT_NOT_AVAILABLE",
        message: "The game removes the options in this duel",
      });
    }
    const otherRole = getOtherRole(playerRole);

    if (duel.status !== "active") {
      throw new ConvexError({ code: "DUEL_NOT_ACTIVE", message: "Duel is not active" });
    }

    // Hint provider is the one who DIDN'T request the hint
    if (duel.hintRequestedBy !== otherRole) throw new ConvexError({ code: "INVALID_STATE", message: "You are not the hint provider" });
    if (!duel.hintAccepted) throw new ConvexError({ code: "HINT_NOT_ACCEPTED", message: "Hint not accepted yet" });

    // The provider works on the requester's options, which are in the
    // requester's language.
    validateEliminationOption(duel, otherRole, option);

    const requesterLanguage = duel.languages[otherRole];
    const currentEliminated =
      duel.currentQuestionHintEffects?.[requesterLanguage]?.eliminatedOptions ?? [];
    if (currentEliminated.includes(option)) {
      throw new ConvexError({ code: "INVALID_STATE", message: "Option already eliminated" });
    }
    if (currentEliminated.length >= PVP_HINT_ELIMINATION_PICKS) {
      throw new ConvexError({ code: "LIMIT_REACHED", message: `Maximum ${PVP_HINT_ELIMINATION_PICKS} options can be eliminated` });
    }

    const nextEliminated = [...currentEliminated, option];
    const update = eliminationUpdate(duel, requesterLanguage, nextEliminated);

    await ctx.db.patch(duelId, update);
  },
});

/** The options a hint takes away in an own-words duel. */
function pickWrongOptions(duel: Doc<"duels">, requesterRole: PlayerRole): string[] {
  const { options, correctOption } = requireWordDuelQuestion(duel, requesterRole);
  return shuffleArray(options.filter((option) => option !== correctOption)).slice(
    0,
    PVP_HINT_ELIMINATION_PICKS
  );
}

function validateEliminationOption(
  duel: Doc<"duels">,
  requesterRole: PlayerRole,
  option: string
) {
    const currentQuestion = getDuelQuestionOrThrow(duel, requesterRole);
    if (currentQuestion.kind !== "word") {
      throw new ConvexError({
        code: "HINT_NOT_AVAILABLE",
        message: "Eliminate-option hints don't apply to sentence rounds",
      });
    }

    if (!currentQuestion.options.includes(option)) {
      throw new ConvexError({ code: "INVALID_INPUT", message: "Invalid option" });
    }

    if (option === currentQuestion.correctOption) {
      throw new ConvexError({ code: "INVALID_INPUT", message: "Cannot eliminate the correct answer" });
    }

}

/** Resume only after the provider finishes both picks, preserving elapsed time. */
function eliminationUpdate(
  duel: Doc<"duels">,
  requesterLanguage: LearningLanguage,
  nextEliminated: string[]
): Partial<Doc<"duels">> {
  const update: Partial<Doc<"duels">> = {
    currentQuestionHintEffects: {
      ...duel.currentQuestionHintEffects,
      [requesterLanguage]: { eliminatedOptions: nextEliminated },
    },
  };
  if (nextEliminated.length < PVP_HINT_ELIMINATION_PICKS) return update;
  const pausedAt = typeof duel.questionTimerPausedAt === "number" ? duel.questionTimerPausedAt : undefined;
  const pauseDuration = pausedAt ? Date.now() - pausedAt : 0;
  if (typeof duel.questionStartTime === "number") {
    update.questionStartTime = duel.questionStartTime + pauseDuration;
  }
  update.questionTimerPausedAt = undefined;
  update.questionTimerPausedBy = undefined;
  return update;
}
