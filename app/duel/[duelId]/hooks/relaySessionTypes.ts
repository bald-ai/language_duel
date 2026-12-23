import { getLanguageName } from "@/lib/languages";
import { getSessionItemAnswer } from "@/lib/sessionItems";
import { formatRevealedAnswer } from "@/lib/stringUtils";
import type { ViewerSafeDuel, ViewerSafeDuelQuestion } from "@/convex/helpers/viewerSafeDuel";

/**
 * The question on the relay table: revealed during feedback and after the duel,
 * masked while the answerer is on it. It is in the answerer's language.
 */
export type RelayServedQuestion = ViewerSafeDuelQuestion;

/**
 * Who handed the round to whom. The picker of a mixed-language duel also reads
 * which language their friend has to answer in.
 */
export function getRelayHandOffLabel(
  duel: Pick<ViewerSafeDuel, "viewerLanguage" | "partnerLanguage">,
  amAnswerer: boolean,
  theirName: string
): string {
  if (amAnswerer) return `from ${theirName}`;
  return duel.viewerLanguage === duel.partnerLanguage
    ? `to ${theirName}`
    : `to ${theirName} in ${getLanguageName(duel.partnerLanguage)}`;
}

/** The answer to the round on the table, in the language it was played in. */
export function getRelayPlayedAnswer(duel: ViewerSafeDuel, amAnswerer: boolean): string | null {
  if (duel.relayAssignedIndex === undefined) return null;
  const itemIndex = duel.itemOrder[duel.relayAssignedIndex];
  // The picker of a mixed-language duel holds the item in their own language.
  const answer =
    !amAnswerer && duel.partnerAnswers
      ? duel.partnerAnswers[itemIndex]
      : getSessionItemAnswer(duel.sessionItems[itemIndex]);
  return answer && formatRevealedAnswer(answer);
}
