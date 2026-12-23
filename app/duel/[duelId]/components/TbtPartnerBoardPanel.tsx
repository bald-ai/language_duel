"use client";

import { LanguageBadge } from "@/app/components/LanguageBadge";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import type { TbtPartnerBoard } from "@/convex/helpers/viewerSafeDuel";
import type { LearningLanguage } from "@/lib/languages";

interface TbtPartnerBoardPanelProps {
  board: TbtPartnerBoard;
  language: LearningLanguage;
  partnerName: string;
}

/**
 * The partner's sentence growing in their own language, for a Tag Team duel
 * where the two players learn different languages.
 */
export function TbtPartnerBoardPanel({
  board,
  language,
  partnerName,
}: TbtPartnerBoardPanelProps) {
  const colors = useAppearanceColors();
  return (
    <div
      className="mt-3 w-full rounded-xl border px-4 py-2 text-center text-sm"
      style={{
        borderColor: colors.primary.dark,
        backgroundColor: colors.background.elevated,
        color: colors.text.DEFAULT,
      }}
      data-testid="tbt-partner-board"
    >
      <div
        className="mb-1 flex items-center justify-center gap-2 text-xs"
        style={{ color: colors.text.muted }}
      >
        {partnerName} <LanguageBadge language={language} />
        {board.isFinished && (
          <span style={{ color: colors.status.success.dark }}>done</span>
        )}
      </div>
      <p className="font-semibold" lang={language}>
        {board.placedWords.length > 0 ? board.placedWords.join(" ") : "…"}
      </p>
    </div>
  );
}
