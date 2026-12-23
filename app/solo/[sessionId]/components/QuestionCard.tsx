"use client";

import type { ReactNode } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import type { SoloQuestionLevel } from "@/lib/soloPracticeRuntime";

interface QuestionCardProps {
  level: SoloQuestionLevel;
  dataTestId?: string;
  children: ReactNode;
}

/** The card around every practice question, with its level badge on top. */
export function QuestionCard({ level, dataTestId, children }: QuestionCardProps) {
  const colors = useAppearanceColors();
  const badgeColors = {
    // Fixed greys, so level 0 looks the same in every palette.
    0: { text: "#9CA3AF", accent: "#6B7280" },
    1: { text: colors.status.success.DEFAULT, accent: colors.status.success.DEFAULT },
    2: { text: colors.status.warning.DEFAULT, accent: colors.status.warning.DEFAULT },
    3: { text: colors.status.danger.DEFAULT, accent: colors.status.danger.DEFAULT },
  }[level];

  return (
    <section
      className="w-full rounded-3xl border-2 p-6 backdrop-blur-sm animate-slide-up delay-300"
      style={{
        backgroundColor: colors.background.elevated,
        borderColor: colors.primary.dark,
        boxShadow: `0 18px 45px ${colors.primary.glow}`,
      }}
      data-testid={dataTestId}
    >
      <div className="flex justify-center mb-4">
        <span
          className="inline-block px-3 py-1 rounded-full border-2 text-xs font-bold uppercase tracking-widest"
          style={{
            color: badgeColors.text,
            borderColor: badgeColors.accent,
            backgroundColor: `${badgeColors.accent}26`,
          }}
        >
          Level {level}
        </span>
      </div>
      {children}
    </section>
  );
}
