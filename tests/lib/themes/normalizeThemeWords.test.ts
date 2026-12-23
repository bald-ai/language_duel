import { describe, expect, it } from "vitest";
import { normalizeThemeWords } from "@/lib/themes/serverValidation";
import { buildLetterSlots } from "@/lib/stringUtils";

describe("normalizeThemeWords", () => {
  it("stores pasted accents as part of their letter, so each letter has one box", () => {
    const [saved] = normalizeThemeWords([
      {
        word: "student",
        answer: " l'élève ".normalize("NFD"),
        wrongAnswers: ["l'école", "la fève", "le lièvre", "la grève", "le rêve", "la trêve"].map(
          (answer) => answer.normalize("NFD")
        ),
      },
    ]);
    expect(saved.answer).toBe("l'élève");
    expect(saved.wrongAnswers[0]).toBe("l'école");
    expect(buildLetterSlots(saved.answer).map((slot) => slot.char).join("")).toBe("lélève");
  });
});
