"use client";

import { LanguageBadge } from "@/app/components/LanguageBadge";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import type { OwnWordsRoundSide, ViewerSafeDuel } from "@/convex/helpers/viewerSafeDuel";
import type { LearningLanguage } from "@/lib/languages";
import { formatRevealedAnswer } from "@/lib/stringUtils";

interface OwnWordsResultsProps {
  duel: Pick<ViewerSafeDuel, "ownWordsRounds" | "viewerLanguage" | "partnerLanguage">;
  theirName: string;
}

/** The finished duel round by round: what each player was asked and how they did. */
export function OwnWordsResults({ duel, theirName }: OwnWordsResultsProps) {
  const colors = useAppearanceColors();
  const rounds = duel.ownWordsRounds ?? [];
  if (rounds.length === 0) return null;

  const countCorrect = (side: "viewer" | "partner") =>
    `${rounds.filter((round) => round[side].isCorrect).length}/${rounds.length}`;
  return (
    <section
      className="mb-4 rounded-lg border p-3"
      style={{ backgroundColor: colors.background.DEFAULT, borderColor: colors.primary.dark }}
      data-testid="own-words-results"
    >
      <h3 className="mb-2 text-center text-sm" style={{ color: colors.text.muted }}>
        Round by round
      </h3>
      <div
        className="mb-2 grid grid-cols-2 gap-3 text-xs font-semibold"
        style={{ color: colors.text.muted }}
      >
        <ColumnTitle name="You" language={duel.viewerLanguage} correct={countCorrect("viewer")} />
        <ColumnTitle
          name={theirName.split(" ")[0]}
          language={duel.partnerLanguage}
          correct={countCorrect("partner")}
        />
      </div>
      <ol>
        {rounds.map((round, index) => (
          <li
            key={index}
            className="grid grid-cols-2 gap-3 border-t py-2 text-sm"
            style={{ borderColor: `${colors.primary.dark}66` }}
          >
            <RoundSide side={round.viewer} language={duel.viewerLanguage} />
            <RoundSide side={round.partner} language={duel.partnerLanguage} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function ColumnTitle({
  name,
  language,
  correct,
}: {
  name: string;
  language: LearningLanguage;
  correct: string;
}) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="min-w-0 truncate">{name}</span>
      <LanguageBadge language={language} />
      <span className="ml-auto tabular-nums">{correct}</span>
    </span>
  );
}

function RoundSide({ side, language }: { side: OwnWordsRoundSide; language: LearningLanguage }) {
  const colors = useAppearanceColors();
  const tone = side.isCorrect ? colors.status.success.dark : colors.status.danger.dark;
  return (
    <div className="flex min-w-0 gap-1.5">
      <ResultMark isCorrect={side.isCorrect} color={tone} />
      <div className="min-w-0">
        <div className="text-xs" style={{ color: colors.text.muted }}>
          {side.prompt}
        </div>
        <div
          className="font-semibold hyphens-auto break-words"
          lang={language}
          style={{ color: colors.text.DEFAULT }}
        >
          {formatRevealedAnswer(side.answer)}
        </div>
        {!side.isCorrect && side.pickedOption && (
          <div className="text-xs line-through" lang={language} style={{ color: tone }}>
            {side.pickedOption}
          </div>
        )}
      </div>
    </div>
  );
}

function ResultMark({ isCorrect, color }: { isCorrect: boolean; color: string }) {
  return (
    <span className="flex-shrink-0" style={{ color }}>
      <svg
        aria-hidden="true"
        className="mt-0.5 h-3 w-3"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={3.5}
        viewBox="0 0 24 24"
      >
        <path d={isCorrect ? "M4 12.5l5.5 5.5L20 6.5" : "M5 5l14 14M19 5L5 19"} />
      </svg>
      <span className="sr-only">{isCorrect ? "Right:" : "Wrong:"}</span>
    </span>
  );
}
