import type { ViewerSafeDuel } from "@/convex/helpers/viewerSafeDuel";
import { getSessionItemAnswer } from "@/lib/sessionItems";
import { getPartnerAnswer } from "../hooks/duelSessionTypes";
import { PartnerAnswerLine } from "./PartnerAnswerLine";

/**
 * The relay item in the language that was not played: the picker's for the
 * answerer, and the picker's own for the picker. Only in mixed-language duels.
 */
export function RelayOtherLanguageLine({
  duel,
  amAnswerer,
  theirName,
}: {
  duel: ViewerSafeDuel;
  amAnswerer: boolean;
  theirName: string;
}) {
  const position = duel.relayAssignedIndex;
  if (position === undefined || !duel.partnerAnswers) return null;
  if (amAnswerer) {
    const partnerAnswer = getPartnerAnswer(duel, position, theirName, null);
    return partnerAnswer ? <PartnerAnswerLine partnerAnswer={partnerAnswer} /> : null;
  }
  const ownItem = duel.sessionItems[duel.itemOrder[position]];
  return (
    <PartnerAnswerLine
      partnerAnswer={{
        name: "You would say",
        language: duel.viewerLanguage,
        text: getSessionItemAnswer(ownItem),
        isCorrect: null,
      }}
    />
  );
}
