import { describe, expect, it } from "vitest";
import { computeOptionState, type OptionContext } from "@/app/duel/[duelId]/components/AnswerOptionButton";
import { NONE_OF_ABOVE } from "@/lib/answerShuffle";

function optionContext(overrides: Partial<OptionContext> = {}): OptionContext {
  return {
    answer: "perro",
    selectedAnswer: null,
    correctAnswer: null,
    hasNoneOption: null,
    isShowingFeedback: false,
    eliminatedOptions: [],
    canEliminate: true,
    opponentAnswer: null,
    showOpponentPick: false,
    ...overrides,
  };
}

describe("computeOptionState", () => {
  it("does not allow elimination until the backend has revealed the answer", () => {
    const state = computeOptionState("perro", optionContext());

    expect(state.canEliminateThis).toBe(false);
    expect(state.isCorrectOption).toBe(false);
  });

  it("allows eliminating revealed wrong answers", () => {
    const state = computeOptionState(
      "perro",
      optionContext({
        correctAnswer: "gato",
        hasNoneOption: false,
      })
    );

    expect(state.canEliminateThis).toBe(true);
    expect(state.isCorrectOption).toBe(false);
  });

  it("adds the gender of an elided noun only once the right option is on show", () => {
    const water = { correctAnswer: "l'eau (f)", hasNoneOption: false, canEliminate: false };
    const textOf = (option: string, overrides: Partial<OptionContext>) =>
      computeOptionState(option, optionContext({ ...water, ...overrides })).text;

    expect(textOf("l'eau", { isShowingFeedback: false })).toBe("l'eau");
    expect(textOf("l'eau", { isShowingFeedback: true })).toBe("l'eau (f)");
    expect(textOf("le lait", { isShowingFeedback: true })).toBe("le lait");
  });

  it("keeps the None option's own text when it was right", () => {
    const state = computeOptionState(
      NONE_OF_ABOVE,
      optionContext({ correctAnswer: "l'eau (f)", hasNoneOption: true, isShowingFeedback: true })
    );
    expect(state).toMatchObject({ isCorrectOption: true, text: NONE_OF_ABOVE });
  });
});
