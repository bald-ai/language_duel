import { describe, expect, it } from "vitest";
import {
  buildLetterSlots,
  formatRevealedAnswer,
  groupSlotsByWord,
  matchesLetterSlot,
  matchesTypedAnswer,
  normalizeEnglishPrompt,
  normalizeForComparison,
  stripAnswerMarker,
  upperCaseLetter,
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

  it("normalizeEnglishPrompt keeps a note at the end, which tells two words apart", () => {
    expect(normalizeEnglishPrompt("  Friend  (F)")).toBe("friend (f)");
    expect(normalizeEnglishPrompt("the café")).toBe("the cafe");
  });
});

describe("the gender note of an elided French noun", () => {
  it("is never part of the question and shows once the answer is revealed", () => {
    expect(stripAnswerMarker("l'eau (f)")).toBe("l'eau");
    expect(formatRevealedAnswer("l'eau (f)")).toBe("l'eau (f)");
    expect(formatRevealedAnswer("prendre(Irr)")).toBe("prendre");
  });
});

describe("typing French and German answers", () => {
  it("accepts either apostrophe", () => {
    expect(matchesTypedAnswer("l’eau", "l'eau (f)")).toBe(true);
  });

  it("accepts spellings for keyboards without the letter", () => {
    expect(matchesTypedAnswer("die strasse", "die Straße")).toBe(true);
    expect(matchesTypedAnswer("l'oeuf", "l'œuf (m)")).toBe(true);
    expect(matchesTypedAnswer("schoen", "schön")).toBe(true);
    expect(matchesTypedAnswer("schon", "schön")).toBe(true);
    expect(matchesTypedAnswer("das Maedchen", "das Mädchen")).toBe(true);
  });

  it("still refuses another word", () => {
    expect(matchesTypedAnswer("die strase", "die Straße")).toBe(false);
    expect(matchesTypedAnswer("eau", "l'eau (f)")).toBe(false);
  });

  it("fills a ß slot with one s and keeps ß as it is on an uppercase tile", () => {
    expect(matchesLetterSlot("s", "ß")).toBe(true);
    expect(matchesLetterSlot("ß", "ß")).toBe(true);
    expect(matchesLetterSlot("t", "ß")).toBe(false);
    expect(matchesLetterSlot("", "ß")).toBe(false);
    expect(upperCaseLetter("ß")).toBe("ß");
    expect(upperCaseLetter("ä")).toBe("Ä");
  });

  it("shows the apostrophe of an elided article for free", () => {
    const slots = buildLetterSlots("l'eau");
    expect(slots.map(({ char }) => char).join("")).toBe("leau");
    expect(groupSlotsByWord("l'eau", slots).map(({ prefix, slots: word }) => [prefix, word.length])).toEqual([
      ["", 1],
      ["'", 3],
    ]);
  });
});
