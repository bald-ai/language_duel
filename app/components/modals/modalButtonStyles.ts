import type { CSSProperties } from "react";
import type { ThemeColors } from "@/lib/appearance";

/**
 * Primary modal button; pair with getGradientButtonStyle.
 */
export const actionButtonClassName =
  "w-full bg-gradient-to-b border-t-2 border-b-4 border-x-2 rounded-xl py-3 px-4 text-sm sm:text-base font-bold uppercase tracking-widest hover:translate-y-0.5 hover:brightness-110 active:translate-y-1 transition-all duration-200 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed";

/**
 * Secondary outline button for neutral actions.
 */
export const outlineButtonClassName =
  "w-full border-2 rounded-xl py-2.5 px-4 text-sm font-bold uppercase tracking-widest transition hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed";

/**
 * Base outline button colors.
 */
export const getOutlineButtonStyle = (colors: ThemeColors): CSSProperties => ({
  backgroundColor: colors.background.elevated,
  borderColor: colors.primary.dark,
  color: colors.text.DEFAULT,
});
