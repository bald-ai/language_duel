"use client";

import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { getGradientButtonStyle } from "@/app/components/gradientButtonStyle";

type BackButtonProps = {
  onClick: () => void;
  label?: string;
  dataTestId?: string;
  className?: string;
};

const baseClassName =
  "w-full bg-gradient-to-b border-t-2 border-b-3 border-x-2 rounded-xl py-2.5 px-4 text-sm font-bold uppercase tracking-widest hover:translate-y-0.5 hover:brightness-110 active:translate-y-1 transition-all duration-200 shadow-md";

export function BackButton({ onClick, label = "Back", dataTestId, className }: BackButtonProps) {
  const colors = useAppearanceColors();

  return (
    <button
      onClick={onClick}
      className={[baseClassName, className].filter(Boolean).join(" ")}
      style={getGradientButtonStyle(colors, "primary")}
      data-testid={dataTestId}
      type="button"
    >
      {label}
    </button>
  );
}
