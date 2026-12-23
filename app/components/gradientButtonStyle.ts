import type { CSSProperties } from "react";
import { getButtonStyles, type ButtonVariant, type ThemeColors } from "@/lib/appearance";

/** Gradient fill and bevelled borders shared by every solid button. */
export function getGradientButtonStyle(colors: ThemeColors, variant: ButtonVariant): CSSProperties {
  const { gradient, border } = getButtonStyles(colors)[variant];
  return {
    backgroundImage: `linear-gradient(to bottom, ${gradient.from}, ${gradient.to})`,
    borderTopColor: border.top,
    borderBottomColor: border.bottom,
    borderLeftColor: border.sides,
    borderRightColor: border.sides,
    color: colors.text.DEFAULT,
    textShadow: "0 2px 4px rgba(0,0,0,0.4)",
  };
}
