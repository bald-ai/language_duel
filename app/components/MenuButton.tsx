"use client";

import { ReactNode } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { getGradientButtonStyle } from "@/app/components/gradientButtonStyle";

interface MenuButtonProps {
  onClick: () => void;
  children: ReactNode;
  dataTestId: string;
}

export function MenuButton({ onClick, children, dataTestId }: MenuButtonProps) {
  const colors = useAppearanceColors();

  return (
    <div className="relative group">
      <button
        onClick={onClick}
        data-testid={dataTestId}
        className="
          w-full bg-gradient-to-b
          border-t-2 border-b-4 border-x-2
          rounded-xl py-2 px-4
          text-sm font-bold uppercase tracking-widest
          hover:translate-y-0.5 hover:border-b-2 hover:brightness-110
          active:translate-y-1 active:border-b-0 active:scale-[0.98]
          transition-all duration-200
          shadow-lg
          backdrop-blur-sm
        "
        style={{
          ...getGradientButtonStyle(colors, "primary"),
          color: "white",
          letterSpacing: "0.15em",
        }}
      >
        <span className="relative z-10 flex items-center justify-start gap-3 pl-1">
          {children}
        </span>
      </button>
    </div>
  );
}
