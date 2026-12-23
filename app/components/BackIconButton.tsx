"use client";

import { useAppearanceColors } from "@/app/components/AppearanceProvider";

interface BackIconButtonProps {
  onClick: () => void;
  dataTestId: string;
  className?: string;
}

/** The square arrow button in page headers. */
export function BackIconButton({ onClick, dataTestId, className = "" }: BackIconButtonProps) {
  const colors = useAppearanceColors();
  return (
    <button
      onClick={onClick}
      className={`p-2 rounded-lg border-2 transition-colors hover:opacity-80 ${className}`.trim()}
      style={{
        backgroundColor: colors.background.elevated,
        borderColor: colors.primary.dark,
      }}
      data-testid={dataTestId}
    >
      <svg className="w-6 h-6" fill="none" stroke={colors.text.muted} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
      </svg>
    </button>
  );
}
