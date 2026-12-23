import { describe, expect, it } from "vitest";
import {
  stripAnswerMarker,
  normalizeForComparison,
} from "@/lib/stringUtils";

describe("stringUtils", () => {
  it("stripAnswerMarker removes the (irr) marker and trims whitespace", () => {
    expect(stripAnswerMarker("hablar (Irr)")).toBe("hablar");
    expect(stripAnswerMarker("comer*")).toBe("comer*");
    expect(stripAnswerMarker("beber (irr)")).toBe("beber");
    expect(stripAnswerMarker("  hola  ")).toBe("hola");
  });

  it("normalizeForComparison treats accent-only differences as equal", () => {
    expect(normalizeForComparison(" el  café ")).toBe("el cafe");
    expect(normalizeForComparison("EL cafe")).toBe("el cafe");
    expect(normalizeForComparison("ir(Irr)")).toBe("ir");
    expect(normalizeForComparison(" inglés ")).toBe("ingles");
    expect(normalizeForComparison("Acción")).toBe("accion");
    expect(normalizeForComparison("  Hola   Mundo  ")).toBe("hola mundo");
  });
});
