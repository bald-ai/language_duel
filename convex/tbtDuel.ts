/**
 * PvE turn-by-turn (TbT) sentence-duel mutations. Two players alternate turns
 * placing the next tile. They share ONE board per question when they learn the
 * same language, and build one board each when they do not:
 *  - a correct tap places the tile and passes the turn;
 *  - a wrong tap places nothing and passes the turn;
 *  - a player whose own board is finished has no more turns in that sentence;
 *  - finishing every board banks a SHARED point for both players and advances;
 *  - if the shared sentence clock runs out first, the sentence ends with no
 *    point and the duel advances.
 *
 * It is cooperative — there is no winner. The per-tap validation and the board
 * storage reuse the sentence machinery (`applySentenceTap` / `sentenceProgress`)
 * through the row `getTbtBoardRole` names; this file only owns the turn pointer
 * and the shared-score advance.
 *
 * Timing reuses the word/sentence-duel model: one shared budget per sentence,
 * anchored on `questionStartTime`. There is no per-turn clock and no scheduler —
 * either client fires `tbtQuestionTimeout` when the shared clock hits zero, and
 * the mutation self-verifies the window so stale/racing calls are ignored. An
 * abandoned duel simply parks (mirrors the normal sentence round and relay).
 */

import { mutation, type MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { ConvexError, v } from "convex/values";
import { getDuelParticipant } from "./helpers/auth";
import { assertDuelMode } from "./rules/duelModeGuards";
import { applySentenceTap } from "./rules/sentenceGameplayRules";
import { getPlayerDeck, isMixedLanguageDuel } from "../lib/duel/decks";
import { getEffectiveQuestionStartTime } from "../lib/duelTiming";
import {
  getNextTbtTurn,
  getTbtBoardRole,
  getTbtQuestionTimeoutSeconds,
  isTbtLastSentence,
  isTbtSentenceBuilt,
  buildTbtAdvancePatch,
} from "../lib/duel/tbtEngine";

function assertActive(duel: Doc<"duels">) {
  if (duel.status !== "active") {
    throw new ConvexError({ code: "DUEL_NOT_ACTIVE", message: "Duel is not active" });
  }
}

interface ActiveTbtState {
  questionIndex: number;
  questionStartTime: number;
  turn: NonNullable<Doc<"duels">["tbtTurn"]>;
}

function requireActiveTbtState(duel: Doc<"duels">): ActiveTbtState {
  assertActive(duel);

  const questionIndex = duel.currentItemIndex;
  const isSentenceForBoth = (["challenger", "opponent"] as const).every(
    (role) => getPlayerDeck(duel, role).duelQuestions[questionIndex]?.kind === "sentence"
  );
  if (!isSentenceForBoth) {
    throw new ConvexError({
      code: "INVALID_TBT_STATE",
      message: "Tag Team duel is missing the current sentence question",
    });
  }
  if (typeof duel.questionStartTime !== "number") {
    throw new ConvexError({
      code: "INVALID_TBT_STATE",
      message: "Tag Team duel is missing the question timer",
    });
  }
  if (!duel.tbtTurn) {
    throw new ConvexError({
      code: "INVALID_TBT_STATE",
      message: "Tag Team duel is missing the current turn",
    });
  }

  return {
    questionIndex,
    questionStartTime: duel.questionStartTime,
    turn: duel.tbtTurn,
  };
}

/** Whether the shared sentence clock has fully elapsed for the current sentence. */
function questionWindowElapsed(
  duel: Doc<"duels">,
  { questionStartTime, questionIndex }: ActiveTbtState,
  now: number
): boolean {
  const effectiveStart = getEffectiveQuestionStartTime(
    questionStartTime,
    questionIndex
  );
  const timeoutSeconds = getTbtQuestionTimeoutSeconds(isMixedLanguageDuel(duel));
  return now - effectiveStart >= timeoutSeconds * 1000;
}

async function patchTbtAdvance(
  ctx: MutationCtx,
  duelId: Id<"duels">,
  duel: Doc<"duels">,
  now: number,
  opts: { bankPoint: boolean; extraPatch?: Partial<Doc<"duels">> }
) {
  const advancePatch = buildTbtAdvancePatch(duel, now, { bankPoint: opts.bankPoint });
  const finishing = isTbtLastSentence(duel);
  await ctx.db.patch(duelId, {
    ...opts.extraPatch,
    ...advancePatch,
    ...(finishing ? { status: "completed" as const } : {}),
  });
}

/**
 * Place the next tile on the caller's board, if it's the caller's turn. The
 * outcome is one of:
 *  - every board finished → bank a shared point, advance (or complete inline);
 *  - any other tap → pass the turn, unless the partner's own board is finished;
 *  - no-op tap (out of bounds / already-placed) → ignored, turn unchanged.
 * The shared sentence clock keeps running across turns — it is not per tap.
 */
export const tbtTap = mutation({
  args: { duelId: v.id("duels"), tileIndex: v.number() },
  handler: async (ctx, { duelId, tileIndex }) => {
    const { duel, playerRole } = await getDuelParticipant(ctx, duelId);
    assertDuelMode(duel, "tbt", "tbtTap");
    const tbtState = requireActiveTbtState(duel);
    const now = Date.now();

    if (questionWindowElapsed(duel, tbtState, now)) {
      await patchTbtAdvance(ctx, duelId, duel, now, { bankPoint: false });
      return;
    }

    if (playerRole !== tbtState.turn) {
      throw new ConvexError({ code: "NOT_AUTHORIZED", message: "It's not your turn" });
    }

    const questionIndex = tbtState.questionIndex;
    const isMixedLanguage = isMixedLanguageDuel(duel);
    const boardRole = getTbtBoardRole(playerRole, isMixedLanguage);
    const { patch: tapPatch, accepted } = applySentenceTap({
      duel,
      questionIndex,
      role: boardRole,
      tileIndex,
    });

    // No-op tap (out of bounds / already-placed tile): ignore so a misclick
    // doesn't burn the turn.
    if (Object.keys(tapPatch).length === 0) return;

    if (isTbtSentenceBuilt(tapPatch.sentenceProgress, questionIndex, isMixedLanguage)) {
      // Sentence built — bank the shared point and advance (or complete inline
      // on the last sentence; cooperative, so no winnerRole).
      await patchTbtAdvance(ctx, duelId, duel, now, {
        bankPoint: true,
        extraPatch: tapPatch,
      });
      return;
    }

    // Correct-but-not-final OR a wrong guess: just pass the turn. The shared
    // sentence clock is untouched (it spans the whole sentence, not the turn).
    // A wrong pick lingers on its board as a subtle marker of what was tried; a
    // correct pick clears it (the placed green tile is now the latest action).
    await ctx.db.patch(duelId, {
      ...tapPatch,
      tbtTurn: getNextTbtTurn(
        tapPatch.sentenceProgress,
        questionIndex,
        playerRole,
        isMixedLanguage
      ),
      tbtLastWrongTiles: {
        ...duel.tbtLastWrongTiles,
        [boardRole]: accepted ? undefined : tileIndex,
      },
    });
  },
});

/**
 * Either client fires this when the shared sentence clock hits zero. Idempotent
 * and self-verifying: it advances only if the window has truly elapsed for the
 * CURRENT sentence, so stale calls (a peer already advanced) and racing
 * double-fires are ignored. Nothing is banked — the sentence wasn't finished.
 */
export const tbtQuestionTimeout = mutation({
  args: { duelId: v.id("duels"), questionIndex: v.number() },
  handler: async (ctx, { duelId, questionIndex }) => {
    const { duel } = await getDuelParticipant(ctx, duelId);
    assertDuelMode(duel, "tbt", "tbtQuestionTimeout");
    if (duel.status !== "active") return;
    if (duel.currentItemIndex !== questionIndex) return; // a newer sentence already started

    const tbtState = requireActiveTbtState(duel);
    const now = Date.now();
    if (!questionWindowElapsed(duel, tbtState, now)) {
      return; // clock hasn't actually run out
    }

    await patchTbtAdvance(ctx, duelId, duel, now, { bankPoint: false });
  },
});
