import {
  THEME_COLOR_CSS_VARS,
  type CssVarTree,
  type ThemeColors,
} from "@/lib/appearance";

// Mirror of THEME_COLOR_CSS_VARS: each var-backed shade becomes a `var(--…)`
// reference. Built from the same manifest the writer uses, so the names cannot
// drift. The glow shades have no CSS variable and are computed below.
type VarRefTree<T> = {
  [K in keyof T]: T[K] extends string ? string : VarRefTree<T[K]>;
};

function buildVarReferences<T extends CssVarTree>(varTree: T): VarRefTree<T> {
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(varTree)) {
    const value = varTree[key];
    result[key] =
      typeof value === "string" ? `var(${value})` : buildVarReferences(value as CssVarTree);
  }
  return result as VarRefTree<T>;
}

const varColors = buildVarReferences(THEME_COLOR_CSS_VARS);

/** Translucent version of any color. (A hex suffix like "var(--x)26" is invalid CSS and paints nothing.) */
export function fadeColor(color: string, percent: number): string {
  return `color-mix(in srgb, ${color} ${percent}%, transparent)`;
}

export const cssVarColors: ThemeColors = {
  ...varColors,
  primary: {
    ...varColors.primary,
    glow: fadeColor(varColors.primary.DEFAULT, 35),
  },
  cta: {
    ...varColors.cta,
    glow: fadeColor(varColors.cta.DEFAULT, 35),
  },
};
