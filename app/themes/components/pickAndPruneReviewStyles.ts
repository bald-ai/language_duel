import type { CSSProperties } from "react";
import type { ThemeColors } from "@/lib/appearance";

type ReviewListStyles = Record<"pill" | "panel" | "row" | "badge" | "action", CSSProperties>;

/** Kept items look like the theme's own; removed ones are tinted red. */
export function getActiveListStyles(colors: ThemeColors): ReviewListStyles {
  return {
    pill: {
      borderColor: colors.primary.DEFAULT,
      color: colors.primary.dark,
      backgroundColor: `${colors.primary.DEFAULT}1A`,
    },
    panel: {
      backgroundColor: `${colors.background.DEFAULT}DD`,
      borderColor: `${colors.primary.DEFAULT}66`,
      boxShadow: `inset 0 1px 0 ${colors.background.elevated}`,
    },
    row: {
      backgroundImage: `linear-gradient(135deg, ${colors.background.elevated} 0%, ${colors.primary.DEFAULT}12 100%)`,
      borderColor: `${colors.primary.DEFAULT}55`,
    },
    badge: {
      backgroundImage: `linear-gradient(135deg, ${colors.cta.DEFAULT}40, ${colors.cta.dark}55)`,
      color: colors.cta.dark,
      border: `1px solid ${colors.cta.DEFAULT}66`,
    },
    action: {
      backgroundColor: `${colors.status.danger.DEFAULT}18`,
      borderColor: `${colors.status.danger.DEFAULT}66`,
      color: colors.status.danger.dark,
    },
  };
}

export function getRemovedListStyles(colors: ThemeColors): ReviewListStyles {
  return {
    pill: {
      borderColor: `${colors.status.danger.DEFAULT}88`,
      color: colors.status.danger.dark,
      backgroundColor: `${colors.status.danger.DEFAULT}14`,
    },
    panel: {
      backgroundColor: `${colors.status.danger.DEFAULT}0F`,
      borderColor: `${colors.status.danger.DEFAULT}44`,
    },
    row: {
      backgroundColor: `${colors.background.elevated}AA`,
      borderColor: `${colors.status.danger.DEFAULT}33`,
      opacity: 0.85,
    },
    badge: {
      backgroundColor: `${colors.status.danger.DEFAULT}22`,
      color: colors.status.danger.dark,
      border: `1px solid ${colors.status.danger.DEFAULT}55`,
    },
    action: {
      backgroundColor: `${colors.secondary.DEFAULT}1A`,
      borderColor: `${colors.secondary.DEFAULT}66`,
      color: colors.secondary.dark,
    },
  };
}
