import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import type { ThemeWithOwner } from "@/convex/themes";
import { ThemeSelector } from "@/app/components/modals/ThemeSelector";
import { ChallengeModal } from "@/app/components/modals/ChallengeModal";
import { ThemeList } from "@/app/themes/components/ThemeList";
import { themeWord } from "@/tests/testUtils/languageFixtures";

const useWeeklyGoalThemeIdsMock = vi.hoisted(() => vi.fn());
const pushMock = vi.hoisted(() => vi.fn());
const backMock = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    back: backMock,
    push: pushMock,
  }),
}));

vi.mock("@/hooks/useWeeklyGoalThemeIds", () => ({
  useWeeklyGoalThemeIds: () => useWeeklyGoalThemeIdsMock(),
}));

function pickerTheme(id: string, name: string) {
  return {
    _id: id as Id<"themes">,
    name,
    contentType: "word" as const,
    itemCount: 1, readyLanguages: ["es" as const],
  };
}

type WordType = "nouns" | "verbs" | "adjectives" | "adverbs";

function themeWithOwner(id: string, name: string, wordType: WordType = "nouns"): ThemeWithOwner {
  return { ownerId: "user_1" as import("../../convex/_generated/dataModel").Id<"users">,
    _id: id as Id<"themes">,
    _creationTime: 1,
    name,
    description: `${name} description`,
    contentType: "word",
    wordType,
    words: [themeWord({ word: "cat", answer: "kocka", wrongAnswers: ["strom", "auto", "more"] })],
    createdAt: 1,
    visibility: "private",
    isOwner: true,
    canEdit: true,
  } as ThemeWithOwner;
}

describe("weekly goal theme markers", () => {
  beforeEach(() => {
    useWeeklyGoalThemeIdsMock.mockReset();
    useWeeklyGoalThemeIdsMock.mockReturnValue(new Set(["theme_1" as Id<"themes">]));
    pushMock.mockReset();
    backMock.mockReset();
  });

  it("marks weekly-goal themes in the solo theme selector", () => {
    render(
      <ThemeSelector requiredLanguages={["es"]}
        themes={[
          pickerTheme("theme_1", "Animals"),
          pickerTheme("theme_2", "Travel"),
        ]}
        selectedThemeIds={[]}
        onConfirmSelection={vi.fn()}
        onCreateTheme={vi.fn()}
      />
    );

    const markers = screen.getAllByTestId("weekly-goal-theme-marker");
    expect(markers).toHaveLength(1);
    expect(markers[0]).toHaveAccessibleName("In your weekly goal");
  });

  it("marks weekly-goal themes in the duel theme selector", () => {
    render(
      <ChallengeModal
        users={[{ _id: "user_1" as Id<"users">, nickname: "Misha", learningLanguage: "es" as const }]}
        viewer={null}
        themes={[
          pickerTheme("theme_1", "Animals"),
          pickerTheme("theme_2", "Travel"),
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

    // The duel modal opens on the opponent step; advance to the Theme step where
    // the selector (and its markers) render.
    fireEvent.click(screen.getByTestId("duel-modal-opponent-user_1"));

    const markers = screen.getAllByTestId("weekly-goal-theme-marker");
    expect(markers).toHaveLength(1);
    expect(markers[0]).toHaveAccessibleName("In your weekly goal");
  });

  it("marks weekly-goal themes in the themes list", () => {
    render(
      <ThemeList
        themes={[
          themeWithOwner("theme_1", "Animals"),
          themeWithOwner("theme_2", "Travel"),
        ]}
        deletingThemeId={null}
        duplicatingThemeId={null}
        onOpenTheme={vi.fn()}
        onDeleteTheme={vi.fn()}
        onDuplicateTheme={vi.fn()}
        onGenerateNew={vi.fn()}
        onBack={vi.fn()}
      />
    );

    const markers = screen.getAllByTestId("weekly-goal-theme-marker");
    expect(markers).toHaveLength(1);
    expect(markers[0]).toHaveAccessibleName("In your weekly goal");
  });

  it("shows adjective theme cards as ADJECTIVES", () => {
    render(
      <ThemeList
        themes={[themeWithOwner("theme_3", "Descriptions", "adjectives")]}
        deletingThemeId={null}
        duplicatingThemeId={null}
        onOpenTheme={vi.fn()}
        onDeleteTheme={vi.fn()}
        onDuplicateTheme={vi.fn()}
        onGenerateNew={vi.fn()}
        onBack={vi.fn()}
      />
    );

    expect(screen.getByTestId("theme-card-theme_3")).toHaveTextContent("ADJECTIVES");
  });
});
