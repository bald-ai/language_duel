import { describe, expect, it } from "vitest";
import {
  applyThemeCssVariables,
  DEFAULT_THEME_NAME,
  getThemeColors,
  isThemeName,
  colorPalettes,
} from "@/lib/appearance";

describe("theme", () => {
  it("isThemeName returns true for known palettes and false for unknown", () => {
    expect(isThemeName(colorPalettes[0].name)).toBe(true);
    expect(isThemeName("unknown-theme")).toBe(false);
  });

  it("getThemeColors fails loudly for unknown names", () => {
    expect(() => getThemeColors("not-a-theme")).toThrow(/Unknown theme name/);
  });

  it("applyThemeCssVariables sets the data-theme attribute and css variables", () => {
    const colors = getThemeColors(DEFAULT_THEME_NAME);
    applyThemeCssVariables(DEFAULT_THEME_NAME, colors);

    const root = document.documentElement;
    expect(root.getAttribute("data-theme")).toBe(DEFAULT_THEME_NAME);
    expect(root.style.getPropertyValue("--color-primary")).toBe(colors.primary.DEFAULT);
  });

  it("applyThemeCssVariables skips css variables when document is undefined", () => {
    const originalDocument = globalThis.document;
    Object.defineProperty(globalThis, "document", {
      value: undefined,
      configurable: true,
      writable: true,
    });

    expect(() => {
      applyThemeCssVariables(DEFAULT_THEME_NAME, getThemeColors(DEFAULT_THEME_NAME));
    }).not.toThrow();

    // restore
    Object.defineProperty(globalThis, "document", {
      value: originalDocument,
      configurable: true,
      writable: true,
    });
  });

  it("getThemeColors returns separate objects for each call", () => {
    const colors = getThemeColors(DEFAULT_THEME_NAME);
    const nextColors = getThemeColors(DEFAULT_THEME_NAME);

    expect(nextColors).toEqual(colors);
    expect(nextColors).not.toBe(colors);
    expect(nextColors.primary).not.toBe(colors.primary);
  });
});
