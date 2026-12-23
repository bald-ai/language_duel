import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { PlayerLanguages } from "../../lib/duel/decks";
import type { LearningLanguage } from "../../lib/languages";

export function getGoalParticipantIds(goal: {
  creatorId: Id<"users">;
  partnerId?: Id<"users">;
}): Id<"users">[] {
  return goal.partnerId === undefined
    ? [goal.creatorId]
    : [goal.creatorId, goal.partnerId];
}

export function getGoalPartnerIdForViewer(
  goal: {
    creatorId: Id<"users">;
    partnerId?: Id<"users">;
  },
  viewerId: Id<"users">
): Id<"users"> | undefined {
  if (goal.creatorId === viewerId) {
    return goal.partnerId;
  }
  if (goal.partnerId === viewerId) {
    return goal.creatorId;
  }
  return undefined;
}

export function isGoalParticipant(
  goal: {
    creatorId: Id<"users">;
    partnerId?: Id<"users">;
  },
  userId: Id<"users">
): boolean {
  return goal.creatorId === userId || goal.partnerId === userId;
}

/**
 * The language a participant practices this goal in. Each participant picks
 * their own while the goal is a draft, and locking freezes both.
 */
export function getGoalLanguage(
  goal: Pick<Doc<"weeklyGoals">, "creatorId" | "creatorLanguage" | "partnerLanguage">,
  userId: Id<"users">
): LearningLanguage {
  if (goal.creatorId === userId) return goal.creatorLanguage;
  if (goal.partnerLanguage === undefined) {
    throw new ConvexError({
      code: "INVALID_STATE",
      message: "Shared weekly goal is missing its partner language",
    });
  }
  return goal.partnerLanguage;
}

/** Every language the goal is practiced in, without repeats. */
export function getGoalLanguages(
  goal: Pick<Doc<"weeklyGoals">, "creatorLanguage" | "partnerLanguage">
): LearningLanguage[] {
  return Array.from(
    new Set([goal.creatorLanguage, goal.partnerLanguage ?? goal.creatorLanguage])
  );
}

/** Languages for a duel on this goal, by who sends the challenge. */
export function getGoalDuelLanguages(
  goal: Pick<Doc<"weeklyGoals">, "creatorId" | "creatorLanguage" | "partnerLanguage">,
  challengerId: Id<"users">,
  opponentId: Id<"users">
): PlayerLanguages {
  return {
    challenger: getGoalLanguage(goal, challengerId),
    opponent: getGoalLanguage(goal, opponentId),
  };
}
