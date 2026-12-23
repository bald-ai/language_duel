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
  return { _id: id as Id<"themes">, name, contentType: "word", itemCount: 5, readyLanguages: ["es" as const] };
}

function sentenceTheme(id: string, name: string): ModalTheme {
  return { _id: id as Id<"themes">, name, contentType: "sentence", itemCount: 7, readyLanguages: ["es" as const] };
}

describe("ThemeSelector grouped sections", () => {
  beforeEach(() => {
    useWeeklyGoalThemeIdsMock.mockReset();
    useWeeklyGoalThemeIdsMock.mockReturnValue(new Set());
  });

  it("groups word and sentence themes under labelled headers (spacious)", () => {
    render(
      <ThemeSelector requiredLanguages={["es"]}
        themes={[
          wordTheme("theme_word", "Commonly Used"),
          sentenceTheme("theme_sentence", "Shopping Sentences"),
        ]}
        selectedThemeIds={[]}
        onConfirmSelection={vi.fn()}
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
      <ThemeSelector requiredLanguages={["es"]}
        themes={[wordTheme("theme_word", "Commonly Used")]}
        selectedThemeIds={[]}
        onConfirmSelection={vi.fn()}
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
        users={[{ _id: "user_1" as Id<"users">, nickname: "Misha", learningLanguage: "es" as const }]}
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
    const props = { compact, selectedThemeIds: [], onConfirmSelection: vi.fn(), onCreateTheme: create };
    const view = render(<ThemeSelector requiredLanguages={["es"]} {...props} themes={undefined} />);
    expect(screen.getByText("Loading themes...")).toBeInTheDocument();
    view.rerender(<ThemeSelector requiredLanguages={["es"]} {...props} themes={[]} emptyMessage="Build a library" />);
    expect(screen.getByText("Build a library")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("theme-selector-create"));
    expect(create).toHaveBeenCalledOnce();
    view.rerender(<ThemeSelector requiredLanguages={["es"]} {...props} themes={[]} hideCreateThemeButton />);
    expect(screen.queryByTestId("theme-selector-create")).toBeNull();
  });
  it("toggles local selections and confirms only the retained theme IDs", () => {
    const confirm = vi.fn();
    const themes = [wordTheme("theme_word", "Words"), sentenceTheme("theme_sentence", "Sentences")];
    themes[0].itemCount = 1; themes[1].itemCount = 1;
    useWeeklyGoalThemeIdsMock.mockReturnValue(new Set(["theme_sentence"]));
    render(<ThemeSelector requiredLanguages={["es"]} themes={themes} selectedThemeIds={[]} onConfirmSelection={confirm} onCreateTheme={vi.fn()} confirmLabel="Start these themes" />);
    const button = screen.getByTestId("theme-selector-confirm") as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText("1 word")).toBeInTheDocument(); expect(screen.getByText("1 round")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("theme-selector-item-theme_word"));
    fireEvent.click(screen.getByTestId("theme-selector-item-theme_sentence"));
    fireEvent.click(screen.getByTestId("theme-selector-item-theme_word"));
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(confirm).toHaveBeenCalledExactlyOnceWith(["theme_sentence"]);
  });
  it("reports controlled changes without replacing the parent's selected IDs", () => {
    const change = vi.fn();
    const themes = [wordTheme("theme_word", "Travel"), sentenceTheme("theme_sentence", "Trips")];
    const props = { themes, selectedThemeIds: [], draftThemeIds: [themes[0]._id], onDraftThemeIdsChange: change, onConfirmSelection: vi.fn(), onCreateTheme: vi.fn(), compact: true, scrollsWithParent: true };
    const view = render(<ThemeSelector requiredLanguages={["es"]} {...props} />);
    expect(screen.getByText("Selected:")).toHaveTextContent("Selected: Travel");
    fireEvent.click(screen.getByTestId("theme-selector-item-theme_sentence"));
    expect(change).toHaveBeenCalledExactlyOnceWith(["theme_word", "theme_sentence"]);
    expect(screen.getByText("Selected:")).toHaveTextContent("Selected: Travel");
    view.rerender(<ThemeSelector requiredLanguages={["es"]} {...props} draftThemeIds={themes.map(t => t._id)} />);
    expect(screen.getByText("2 themes")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("theme-selector-item-theme_word"));
    expect(change).toHaveBeenLastCalledWith(["theme_sentence"]);
    view.rerender(<ThemeSelector requiredLanguages={["es"]} {...props} draftThemeIds={[]} />);
    expect(screen.queryByText("Selected:")).toBeNull();
  });
  it("can hide the standalone confirm action", () => {
    render(<ThemeSelector requiredLanguages={["es"]} themes={[wordTheme("theme_word", "Travel")]} selectedThemeIds={[]} onConfirmSelection={vi.fn()} onCreateTheme={vi.fn()} hideConfirmButton />);
    expect(screen.queryByTestId("theme-selector-confirm")).toBeNull();
  });
});

describe("when no theme can be played in the chosen languages", () => {
  const themes = [wordTheme("theme_word", "Travel"), wordTheme("theme_food", "Food")];
  const props = { selectedThemeIds: [], onConfirmSelection: vi.fn(), hideConfirmButton: true };

  beforeEach(() => {
    useWeeklyGoalThemeIdsMock.mockReturnValue(new Set());
  });

  it("says what is missing and leads to the themes", () => {
    const manageThemes = vi.fn();
    render(
      <ThemeSelector {...props} compact themes={themes} requiredLanguages={["fr", "es"]} onCreateTheme={manageThemes} />
    );
    expect(screen.getByTestId("theme-selector-none-ready")).toHaveTextContent(
      "No theme here can be played in French and Spanish yet."
    );
    fireEvent.click(screen.getByTestId("theme-selector-manage"));
    expect(manageThemes).toHaveBeenCalledOnce();
  });

  it("offers no way out where themes cannot be opened, as in goal practice", () => {
    render(
      <ThemeSelector {...props} themes={themes} requiredLanguages={["de"]} onCreateTheme={vi.fn()} hideCreateThemeButton />
    );
    expect(screen.getByTestId("theme-selector-none-ready")).toHaveTextContent("German");
    expect(screen.queryByTestId("theme-selector-manage")).toBeNull();
  });

  it("stays quiet as soon as one theme is ready", () => {
    const food: ModalTheme = { ...themes[1], readyLanguages: ["es", "fr"] };
    render(
      <ThemeSelector {...props} themes={[themes[0], food]} requiredLanguages={["fr", "es"]} onCreateTheme={vi.fn()} />
    );
    expect(screen.queryByTestId("theme-selector-none-ready")).toBeNull();
    expect(screen.getByTestId("theme-selector-item-theme_word")).toHaveTextContent("Needs French");
  });
});
