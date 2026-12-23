import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import { WordCard } from "@/app/solo/learn/[sessionId]/components/WordCard";

function props(overrides: Partial<ComponentProps<typeof WordCard>> = {}): ComponentProps<typeof WordCard> {
  return {
    word: { kind: "word", word: "cat", answer: "el gato", wrongAnswers: [], themeId: "theme" as Id<"themes">, themeName: "Animals" },
    position: 3, confidence: 1, maxConfidenceLevel: 3, onConfidenceChange: vi.fn(),
    revealedPositions: [], onReveal: vi.fn(), onHide: vi.fn(),
    isTTSPlaying: false, isTTSDisabled: false, onPlayTTS: vi.fn(), dataTestIdBase: "card", ...overrides,
  };
}

describe("word study card", () => {
  it("gives one letter hint per three letters and stops once they are used", () => {
    const p = props();
    const view = render(<WordCard {...p} />);
    expect(screen.getByTestId("card-position")).toHaveTextContent("3");
    expect(screen.getByTestId("card-hints-remaining")).toHaveTextContent("2");
    fireEvent.click(screen.getByTestId("card-hint-letter-3"));
    expect(p.onReveal).toHaveBeenCalledExactlyOnceWith([3]);
    view.rerender(<WordCard {...p} revealedPositions={[3, 0]} />);
    expect(screen.getByTestId("card-hint-letter-3")).toHaveTextContent("G");
    expect(screen.getByTestId("card-hints-remaining")).toHaveTextContent("0");
    fireEvent.click(screen.getByTestId("card-hint-letter-3"));
    fireEvent.click(screen.getByTestId("card-hint-letter-4"));
    expect(p.onReveal).toHaveBeenCalledOnce();
  });

  it("switches full reveal to hide after all answer letters are visible", () => {
    const p = props();
    const view = render(<WordCard {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    expect(p.onReveal).toHaveBeenCalledExactlyOnceWith([0, 1, 3, 4, 5, 6]);
    view.rerender(<WordCard {...p} revealedPositions={[0, 1, 3, 4, 5, 6]} />);
    fireEvent.click(screen.getByRole("button", { name: "Hide answer" }));
    expect(p.onHide).toHaveBeenCalledOnce();
  });

  it("offers audio even when no recording was saved", () => {
    const p = props();
    render(<WordCard {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Listen" }));
    expect(p.onPlayTTS).toHaveBeenCalledOnce();
  });
});
