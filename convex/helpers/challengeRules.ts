/** Checks every kind of friend challenge makes when it is sent or answered. */

import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { CHALLENGE_INVITE_TTL_MS } from "../constants";
import { isCreatedAtExpired } from "../../lib/cleanupExpiry";
import { areUsersFriendsInDb } from "./relationshipPolicy";

/** Load the player being challenged. Only friends can be challenged. */
export async function requireFriendToChallenge(
  ctx: MutationCtx,
  challengerId: Id<"users">,
  opponentId: Id<"users">
): Promise<Doc<"users">> {
  if (opponentId === challengerId) {
    throw new ConvexError({ code: "CANNOT_SELF_TARGET", message: "Cannot challenge yourself" });
  }

  const opponent = await ctx.db.get(opponentId);
  if (!opponent) throw new ConvexError({ code: "NOT_FOUND", message: "Opponent not found" });

  const areFriends = await areUsersFriendsInDb(ctx, challengerId, opponentId);
  if (!areFriends) {
    throw new ConvexError({ code: "NOT_AUTHORIZED", message: "You can only challenge friends" });
  }
  return opponent;
}

export function rejectExpiredChallenge(challenge: Doc<"challenges">, now: number) {
  if (!isCreatedAtExpired(challenge.createdAt, now, CHALLENGE_INVITE_TTL_MS)) return;
  throw new ConvexError({ code: "INVALID_STATE", message: "Challenge has expired" });
}

/**
 * Shared guard for responding to a challenge invite (accept or decline): the
 * caller must be the invited opponent and the invite must still be pending.
 * Expiry is checked separately because only accept is gated on it — declining
 * an expired-but-pending invite should still dismiss it.
 */
export function assertRespondableByOpponent(
  challenge: Doc<"challenges">,
  userId: Id<"users">
) {
  if (challenge.opponentId !== userId) {
    throw new ConvexError({
      code: "NOT_AUTHORIZED",
      message: "Only the invited opponent can respond to this challenge",
    });
  }
  if (challenge.status !== "pending") {
    throw new ConvexError({
      code: "INVALID_STATE",
      message: "Challenge is no longer pending",
    });
  }
}
