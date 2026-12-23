import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import type { ModalTheme } from "@/app/components/modals/types";
import { ThemeSelector } from "@/app/components/modals/ThemeSelector";
import { ChallengeModal } from "@/app/components/modals/ChallengeModal";

const useWeeklyGoalThemeIdsMock = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/useWeeklyGoalThemeIds", () => ({
  useWeeklyGoalThemeIds: () => useWeeklyGoalThemeIdsMock(),
}));

function wordTheme(id: string, name: string): ModalTheme {
  return { _id: id as Id<"themes">, name, contentType: "word", itemCount: 5 };
}

function sentenceTheme(id: string, name: string): ModalTheme {
  return { _id: id as Id<"themes">, name, contentType: "sentence", itemCount: 7 };
}

describe("ThemeSelector grouped sections", () => {
  beforeEach(() => {
    useWeeklyGoalThemeIdsMock.mockReset();
    useWeeklyGoalThemeIdsMock.mockReturnValue(new Set());
  });

  it("groups word and sentence themes under labelled headers (spacious)", () => {
    render(
      <ThemeSelector
        themes={[
          wordTheme("theme_word", "Commonly Used"),
          sentenceTheme("theme_sentence", "Shopping Sentences"),
        ]}
        selectedThemeIds={[]}
        onThemeIdsChange={vi.fn()}
        onCreateTheme={vi.fn()}
      />
    );

    const wordHeader = screen.getByTestId("theme-selector-item-group-word");
    const sentenceHeader = screen.getByTestId("theme-selector-item-group-sentence");
    expect(wordHeader).toHaveTextContent("Words");
    expect(sentenceHeader).toHaveTextContent("Sentences");
  });

  it("omits a group header when no theme of that type exists", () => {
    render(
      <ThemeSelector
        themes={[wordTheme("theme_word", "Commonly Used")]}
        selectedThemeIds={[]}
        onThemeIdsChange={vi.fn()}
        onCreateTheme={vi.fn()}
      />
    );

    expect(screen.getByTestId("theme-selector-item-group-word")).toBeInTheDocument();
    expect(
      screen.queryByTestId("theme-selector-item-group-sentence")
    ).not.toBeInTheDocument();
  });

  it("shows grouped headers in the duel creation modal (compact)", () => {
    render(
      <ChallengeModal
        users={[{ _id: "user_1" as Id<"users">, nickname: "Misha" }]}
        viewer={null}
        themes={[
          wordTheme("theme_word", "Commonly Used"),
          sentenceTheme("theme_sentence", "Shopping Sentences"),
        ]}
        pendingChallenges={[]}
        isJoiningDuel={false}
        isCreatingChallenge={false}
        onAcceptChallenge={vi.fn()}
        onDeclineChallenge={vi.fn()}
        onCreateChallenge={vi.fn()}
        onClose={vi.fn()}
        onNavigateToThemes={vi.fn()}
      />
    );

    // The wizard opens on the Opponent step; pick a friend to reach the Theme step.
    fireEvent.click(screen.getByTestId("duel-modal-opponent-user_1"));

    const wordHeader = screen.getByTestId("duel-modal-theme-group-word");
    const sentenceHeader = screen.getByTestId("duel-modal-theme-group-sentence");
    expect(within(wordHeader).getByText("Words")).toBeInTheDocument();
    expect(within(sentenceHeader).getByText("Sentences")).toBeInTheDocument();
    expect(screen.getByTestId("duel-modal-theme-theme_word")).toBeInTheDocument();
    expect(screen.getByTestId("duel-modal-theme-theme_sentence")).toBeInTheDocument();
  });
  it.each([false, true])("renders loading and empty states in compact=%s", compact => {
    const create = vi.fn();
    const props = { compact, selectedThemeIds: [], onThemeIdsChange: vi.fn(), onCreateTheme: create };
    const view = render(<ThemeSelector {...props} themes={undefined} />);
    expect(screen.getByText("Loading themes...")).toBeInTheDocument();
    expect(screen.queryByTestId("theme-selector-create")).toBeNull();
    view.rerender(<ThemeSelector {...props} themes={[]} />);
    expect(screen.getByText("No themes available yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("theme-selector-create"));
    expect(create).toHaveBeenCalledOnce();
    view.rerender(<ThemeSelector {...props} themes={[]} hideCreateThemeButton />);
    expect(screen.queryByTestId("theme-selector-create")).toBeNull();
  });
  it("counts words and rounds, in singular for one", () => {
    const themes = [
      wordTheme("one_word", "A"), wordTheme("words", "B"), sentenceTheme("one_round", "C"), sentenceTheme("rounds", "D"),
    ];
    themes[0].itemCount = 1; themes[2].itemCount = 1;
    render(<ThemeSelector themes={themes} selectedThemeIds={[]} onThemeIdsChange={vi.fn()} onCreateTheme={vi.fn()} />);
    for (const count of ["1 word", "5 words", "1 round", "7 rounds"]) expect(screen.getByText(count)).toBeInTheDocument();
  });
  it.each([false, true])("adds and removes themes from the parent's selection in compact=%s", compact => {
    const change = vi.fn();
    const themes = [wordTheme("theme_word", "Travel"), sentenceTheme("theme_sentence", "Trips")];
    const props = { themes, compact, onThemeIdsChange: change, onCreateTheme: vi.fn() };
    const view = render(<ThemeSelector {...props} selectedThemeIds={[themes[0]._id]} />);
    expect(screen.getByTestId("theme-selector-item-theme_word")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByTestId("theme-selector-item-theme_sentence"));
    expect(change).toHaveBeenCalledExactlyOnceWith(["theme_word", "theme_sentence"]);
    view.rerender(<ThemeSelector {...props} selectedThemeIds={themes.map(t => t._id)} />);
    fireEvent.click(screen.getByTestId("theme-selector-item-theme_word"));
    expect(change).toHaveBeenLastCalledWith(["theme_sentence"]);
  });
  it("sums up the selection below the compact list", () => {
    const themes = [wordTheme("theme_word", "Travel"), sentenceTheme("theme_sentence", "Trips")];
    const props = { themes, compact: true, onThemeIdsChange: vi.fn(), onCreateTheme: vi.fn() };
    const view = render(<ThemeSelector {...props} selectedThemeIds={[themes[0]._id]} />);
    expect(screen.getByText("Selected:")).toHaveTextContent("Selected: Travel");
    view.rerender(<ThemeSelector {...props} selectedThemeIds={themes.map(t => t._id)} />);
    expect(screen.getByText("Selected:")).toHaveTextContent("Selected: 2 themes");
    view.rerender(<ThemeSelector {...props} selectedThemeIds={[]} />);
    expect(screen.queryByText("Selected:")).toBeNull();
  });

  it.each([true, false])("marks only the themes of the weekly goal in compact=%s", (compact) => {
    useWeeklyGoalThemeIdsMock.mockReturnValue(new Set(["theme_goal" as Id<"themes">]));
    render(
      <ThemeSelector
        themes={[wordTheme("theme_goal", "Animals"), wordTheme("theme_other", "Travel")]}
        selectedThemeIds={[]}
        onThemeIdsChange={vi.fn()}
        onCreateTheme={vi.fn()}
        compact={compact}
      />
    );

    expect(screen.getByTestId("weekly-goal-theme-marker")).toHaveAccessibleName("In your weekly goal");
  });
});
