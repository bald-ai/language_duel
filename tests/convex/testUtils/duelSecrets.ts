/**
 * What a player must not be able to read out of the duel their client receives,
 * worked out from the stored duel and the rules of the game rather than from the
 * masking code.
 */

import { expect } from "vitest";
import { getPlayerDeck, isMixedLanguageDuel, isOwnWordsDuel } from "@/lib/duel/decks";
import type { DuelRole } from "@/lib/duelRole";
import type { ViewerSafeDuelQuestion } from "@/convex/helpers/viewerSafeDuel";
import { stripAnswerMarker } from "@/lib/stringUtils";
import { otherRole, type DuelGame } from "./duelTable";

/** Which players' versions of a position the viewer has already been shown. */
function getRevealedRoles(game: DuelGame, viewer: DuelRole, position: number): DuelRole[] {
  const duel = game.stored;
  const partner = otherRole(viewer);
  if (duel.status !== "active") return [viewer, partner];
  if (duel.duelMode === "relay") {
    const isFeedback = duel.relayPhase === "feedback" && duel.relayAssignedIndex === position;
    return isFeedback ? [viewer, partner] : [];
  }
  if (position < duel.currentItemIndex) return [viewer, partner];
  // A round ends as soon as both have answered, so only the viewer's own side
  // can be open while the round is still running.
  return position === duel.currentItemIndex && duel[`${viewer}Answered`] ? [viewer] : [];
}

/** Options and tiles contain the answer by design, so they are left out of the search. */
function withoutChoices(question: ViewerSafeDuelQuestion | null) {
  if (!question) return null;
  return question.kind === "word"
    ? { ...question, options: [] }
    : { ...question, tilePool: [] };
}

/** Fail if either player's view holds an answer that is still open for them. */
export async function expectNoOpenAnswers(game: DuelGame): Promise<void> {
  const duel = game.stored;
  // In both kinds of duel the partner has answers the viewer does not know.
  const hasOwnAnswers = isMixedLanguageDuel(duel) || isOwnWordsDuel(duel);

  for (const viewer of ["challenger", "opponent"] as const) {
    const partner = otherRole(viewer);
    const view = await game.view(viewer);
    const searchable = JSON.stringify({
      ...view,
      duelQuestions: view.duelQuestions.map(withoutChoices),
      relayServedQuestion: withoutChoices(view.relayServedQuestion),
      ...(isOwnWordsDuel(duel) ? {} : { hintRequesterQuestion: null }),
    });
    const everything = JSON.stringify(view);

    for (const privateField of ["decks", "playerDecks", "playedRounds", "seed", "relayHardQuestions"]) {
      expect(view, `${viewer} receives ${privateField}`).not.toHaveProperty(privateField);
    }

    duel.itemOrder.forEach((_, position) => {
      const revealed = getRevealedRoles(game, viewer, position);
      for (const role of hasOwnAnswers ? [viewer, partner] : [viewer]) {
        if (revealed.includes(role)) continue;
        const answer = stripAnswerMarker(game.storedAnswer(role, position));
        expect(searchable, `${viewer} can read "${answer}"`).not.toContain(answer);
        expect(everything, `${viewer} can play "${answer}"`).not.toContain(
          game.recordingId(role, position)
        );
      }
      // Relay shows both players the question the answerer is on, and a hint
      // giver picks from the partner's options. In an own-words duel the game picks.
      const givesHint =
        !isOwnWordsDuel(duel) &&
        position === duel.currentItemIndex &&
        duel.hintAccepted &&
        duel.hintRequestedBy === partner;
      if (!hasOwnAnswers || revealed.includes(partner) || duel.duelMode === "relay" || givesHint) return;
      const partnerQuestion = getPlayerDeck(duel, partner).duelQuestions[position];
      const choices =
        partnerQuestion.kind === "word" ? partnerQuestion.options : partnerQuestion.tilePool;
      expect(everything, `${viewer} receives the partner's choices`).not.toContain(
        JSON.stringify(choices)
      );
    });

    // An open item may only say what is asked. The wrong answers would single out
    // the right option, and the meanings are listed in the order of the sentence.
    duel.itemOrder.forEach((itemIndex, position) => {
      if (getRevealedRoles(game, viewer, position).includes(viewer)) return;
      const item = view.sessionItems[itemIndex];
      expect(item.kind === "word" ? item.wrongAnswers : item.wordMeanings).toEqual([]);
      expect(item.kind === "word" ? [] : item.distractors).toEqual([]);
      expect(item.ttsStorageId).toBeUndefined();
    });

    // Each player builds alone in PvP and PvE, even with the same sentence.
    if (duel.duelMode === "pvp" || duel.duelMode === "pve") {
      expect(view.sentenceProgress.filter((row) => row.role === partner)).toEqual([]);
    }

    // The partner's pick would tell which option is right.
    if (duel.status === "active" && duel[`${partner}Answered`] && !duel[`${viewer}Answered`]) {
      expect(view[`${partner}LastAnswer`]).toBeUndefined();
      expect(view.partnerLastAnswerCorrect).toBeNull();
    }
  }
}
