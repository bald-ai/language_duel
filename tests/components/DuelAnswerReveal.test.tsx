/**
 * The real duel screen around one answered word round. Options lose the note a
 * stored answer ends with, "(Irr)" or "(f)", so the reveal has to recognize the
 * right option without it. The gender comes back once the answer is out.
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DuelSession from "@/app/duel/[duelId]/DuelSession";
import { cssVarColors as colors } from "@/app/components/themeCssVars";
import type { Id } from "@/convex/_generated/dataModel";
import type { ViewerSafeDuel } from "@/convex/helpers/viewerSafeDuel";
import { buildDuelQuestionSnapshot } from "@/lib/answerShuffle";
import type { LearningLanguage } from "@/lib/languages";
import type { SessionWordItem } from "@/lib/sessionItems";
import { viewerSafeDuel } from "@/tests/testUtils/languageFixtures";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("convex/react", () => ({ useMutation: () => vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/hooks/useTTS", () => ({ useTTS: () => ({ isPlaying: false, playTTS: vi.fn() }) }));

const PLAYERS = {
  challenger: { name: "Alice" },
  opponent: { name: "Bob" },
} as unknown as Pick<Parameters<typeof DuelSession>[0], "challenger" | "opponent">;

function wordRound(answer: string, language: LearningLanguage) {
  const item: SessionWordItem = {
    kind: "word",
    word: "prompt",
    answer,
    wrongAnswers: ["uno", "dos", "tres", "cuatro", "cinco", "seis"],
    themeId: "theme" as Id<"themes">,
    themeName: "TOWN",
  };
  const question = buildDuelQuestionSnapshot(item, 0, { level: "easy", wrongCount: 3 }, language);
  const { correctOption: _correctOption, ...openQuestion } = question;
  const open = viewerSafeDuel({
    _id: "duel" as Id<"duels">,
    viewerLanguage: language,
    partnerLanguage: language,
    status: "active",
    duelMode: "pvp",
    sourceType: "normal",
    sessionItems: [{ ...item, answer: "", wrongAnswers: [] }],
    itemOrder: [0],
    currentItemIndex: 0,
    duelQuestions: [{ ...openQuestion, answerRevealedToViewer: false }],
    questionStartTime: Date.now(),
    challengerAnswered: false,
    opponentAnswered: false,
    challengerScore: 0,
    opponentScore: 0,
    hintPoolUsed: [],
  });
  const answered: ViewerSafeDuel = {
    ...open,
    sessionItems: [item],
    duelQuestions: [{ ...question, answerRevealedToViewer: true }],
    challengerAnswered: true,
  };
  return { open, answered };
}

describe("the reveal of an answered word", () => {
  it.each([
    ["ir (Irr)", "ir", "ir", "es"],
    ["l'eau (f)", "l'eau", "l'eau (f)", "fr"],
    ["der Hund", "der Hund", "der Hund", "de"],
  ] as const)("marks the right pick for %s as right", (answer, option, revealed, language) => {
    const { open, answered } = wordRound(answer, language);
    const view = render(<DuelSession {...PLAYERS} duel={open} viewerRole="challenger" />);
    fireEvent.click(screen.getByText(option));
    fireEvent.click(screen.getByTestId("duel-confirm"));
    view.rerender(<DuelSession {...PLAYERS} duel={answered} viewerRole="challenger" />);

    expect(screen.getByText(revealed).style.borderColor).toBe(colors.status.success.DEFAULT);
  });

  it("puts the partner's own word above the options, where a small phone shows it", () => {
    const { open, answered } = wordRound("der Hund", "de");
    const ownWordsRounds = [
      {
        viewer: { prompt: "prompt", answer: "der Hund", pickedOption: "der Hund", isCorrect: true },
        partner: { prompt: "knife", answer: "el cuchillo", pickedOption: "el tenedor", isCorrect: false },
      },
    ];
    const view = render(
      <DuelSession {...PLAYERS} duel={{ ...open, ownWordsRounds: [] }} viewerRole="challenger" />
    );
    fireEvent.click(screen.getByText("der Hund"));
    fireEvent.click(screen.getByTestId("duel-confirm"));
    expect(screen.queryByTestId("partner-answer")).not.toBeInTheDocument();
    // Both have answered, so the duel moves on while this round is still shown.
    const roundOver = {
      ...answered,
      ownWordsRounds,
      sessionItems: [...answered.sessionItems, ...open.sessionItems],
      duelQuestions: [...answered.duelQuestions, ...open.duelQuestions],
      itemOrder: [0, 1],
      currentItemIndex: 1,
      challengerAnswered: false,
    };
    view.rerender(<DuelSession {...PLAYERS} duel={roundOver} viewerRole="challenger" />);

    const partnerLine = screen.getByTestId("partner-answer");
    expect(partnerLine).toHaveTextContent("knife →el cuchillomissed it");
    expect(partnerLine.compareDocumentPosition(screen.getByText("der Hund"))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });
});
