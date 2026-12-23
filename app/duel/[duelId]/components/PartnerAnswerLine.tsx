import { LanguageBadge } from "@/app/components/LanguageBadge";
import { cssVarColors as colors } from "@/app/components/themeCssVars";
import { formatRevealedAnswer } from "@/lib/stringUtils";
import type { PartnerAnswer } from "../hooks/duelSessionTypes";

/**
 * How the partner's language says the word both players just did. Shown on the
 * reveal of a mixed-language round, so each player sees a bit of the other's.
 */
export function PartnerAnswerLine({ partnerAnswer }: { partnerAnswer: PartnerAnswer }) {
  const { name, language, text, isCorrect } = partnerAnswer;
  return (
    <div
      className="mt-4 flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-xl border px-4 py-2 text-center text-sm"
      style={{
        borderColor: colors.primary.dark,
        backgroundColor: colors.background.elevated,
        color: colors.text.DEFAULT,
      }}
      data-testid="partner-answer"
    >
      <span style={{ color: colors.text.muted }}>{name}</span>
      <LanguageBadge language={language} />
      <span className="min-w-0 font-bold hyphens-auto" lang={language}>
        {formatRevealedAnswer(text)}
      </span>
      {isCorrect !== null && (
        <span
          style={{
            color: isCorrect ? colors.status.success.dark : colors.status.danger.dark,
          }}
        >
          {isCorrect ? "got it" : "missed it"}
        </span>
      )}
    </div>
  );
}
