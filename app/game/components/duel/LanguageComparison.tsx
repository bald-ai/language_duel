"use client";

import { LanguageBadge } from "@/app/components/LanguageBadge";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import type { LearningLanguage } from "@/lib/languages";
import { getSessionItemAnswer, getSessionItemPrompt, type SessionItem } from "@/lib/sessionItems";
import { formatRevealedAnswer } from "@/lib/stringUtils";

interface LanguageComparisonProps {
  duel: {
    sessionItems: SessionItem[];
    itemOrder: number[];
    partnerAnswers: Array<string | null> | null;
    viewerLanguage: LearningLanguage;
    partnerLanguage: LearningLanguage;
  };
  theirName: string;
}

/**
 * The finished duel side by side: every item in both players' languages, in the
 * order they played it. Renders nothing when both learn the same language.
 */
export function LanguageComparison({ duel, theirName }: LanguageComparisonProps) {
  const colors = useAppearanceColors();
  const { partnerAnswers } = duel;
  if (!partnerAnswers) return null;

  return (
    <section
      className="mb-4 rounded-lg border p-4"
      style={{ backgroundColor: colors.background.DEFAULT, borderColor: colors.primary.dark }}
      data-testid="language-comparison"
    >
      <h3 className="mb-3 text-center text-sm" style={{ color: colors.text.muted }}>
        What you both said
      </h3>
      <div
        className="mb-2 flex justify-between text-xs font-semibold"
        style={{ color: colors.text.muted }}
      >
        <span className="flex items-center gap-1.5">
          You <LanguageBadge language={duel.viewerLanguage} />
        </span>
        <span className="flex items-center gap-1.5">
          {theirName.split(" ")[0]} <LanguageBadge language={duel.partnerLanguage} />
        </span>
      </div>
      <ul className="max-h-64 space-y-2 overflow-y-auto">
        {duel.itemOrder.map((itemIndex) => {
          const item = duel.sessionItems[itemIndex];
          return (
            <li
              key={itemIndex}
              className="border-t pt-2 text-sm"
              style={{ borderColor: `${colors.primary.dark}66` }}
            >
              <div className="text-xs" style={{ color: colors.text.muted }}>
                {getSessionItemPrompt(item)}
              </div>
              <div className="grid grid-cols-2 gap-3 font-semibold hyphens-auto">
                <span lang={duel.viewerLanguage} style={{ color: colors.text.DEFAULT }}>
                  {formatRevealedAnswer(getSessionItemAnswer(item))}
                </span>
                <span
                  className="text-right"
                  lang={duel.partnerLanguage}
                  style={{ color: colors.secondary.dark }}
                >
                  {formatRevealedAnswer(partnerAnswers[itemIndex] ?? "")}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
