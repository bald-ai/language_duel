import { useState } from "react";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { WordEntry } from "@/lib/types";
import { VIEW_MODES, type ViewMode } from "@/app/themes/constants";
import type { ThemeDetailTheme } from "@/app/themes/components/ThemeDetail";
import { useThemeGenerationController } from "@/app/themes/hooks/useThemeGenerationController";
import { LLM_GENERATE_MORE_WORDS_CREDITS } from "@/lib/credits/constants";

const mocks = vi.hoisted(() => ({
  currentUser: { llmCreditsRemaining: 1000 } as { llmCreditsRemaining: number } | null | undefined,
  generateTheme: vi.fn(),
  generateMoreWords: vi.fn(),
  addWord: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock("@/lib/themes/api", () => ({
  generateTheme: mocks.generateTheme,
  generateMoreWords: mocks.generateMoreWords,
  addWord: mocks.addWord,
}));
vi.mock("convex/react", () => ({ useQuery: () => mocks.currentUser }));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError } }));

const entry = (word: string): WordEntry => ({ word, answer: `el ${word}`, wrongAnswers: ["a", "b", "c", "d", "e", "f"] });
const cat = entry("cat");
const openTheme: ThemeDetailTheme = {
  name: "ANIMALS", wordType: "nouns", visibility: "private", isOwner: true, canEdit: true,
};
const openDraft = vi.fn();

function mount(selectedTheme: ThemeDetailTheme | null = openTheme) {
  return renderHook(() => {
    const [localWords, setLocalWords] = useState<WordEntry[]>(selectedTheme ? [cat] : []);
    const [viewMode, setViewMode] = useState<ViewMode>(VIEW_MODES.LIST);
    return {
      ...useThemeGenerationController({
        selectedTheme, selectedWordType: "nouns", localWords, setLocalWords, openDraft, setViewMode,
      }),
      localWords,
      viewMode,
    };
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.currentUser = { llmCreditsRemaining: 1000 };
});

it.each([["  home pets  ", "home pets"], ["", undefined]])("sends the new-theme form with prompt %j and opens a draft of the kept words", async (themePrompt, sentPrompt) => {
  mocks.generateTheme.mockResolvedValue({ success: true, data: [entry("run"), entry("eat")] });
  const { result } = mount(null);
  act(() => result.current.handleOpenGenerateModal());
  act(() => {
    result.current.generateModalProps.onThemeNameChange("Actions");
    result.current.generateModalProps.onThemePromptChange(themePrompt);
    result.current.generateModalProps.onWordTypeChange("verbs");
  });
  await act(async () => result.current.generateModalProps.onGenerate());
  expect(mocks.generateTheme).toHaveBeenCalledExactlyOnceWith({
    themeName: "Actions", themePrompt: sentPrompt, wordType: "verbs", wordCount: 20,
  });
  expect(result.current.viewMode).toBe(VIEW_MODES.PICK_AND_PRUNE_REVIEW);
  expect(result.current.pickAndPruneReviewProps.reviewKind).toBe("new-theme");
  expect(result.current.generateModalProps).toMatchObject({ isOpen: false, themeName: "", themePrompt: "", wordType: "nouns" });
  expect(openDraft).not.toHaveBeenCalled();

  act(() => result.current.pickAndPruneReviewProps.onRemove(0));
  act(() => result.current.pickAndPruneReviewProps.onContinue());
  expect(openDraft).toHaveBeenCalledExactlyOnceWith({
    name: "ACTIONS", description: "Generated theme for: Actions", wordType: "verbs", words: [entry("eat")],
    visibility: "private", friendsCanEdit: false, saveRequestId: expect.any(String),
  });
});

it("needs a theme name and keeps the form after a failure", async () => {
  mocks.generateTheme.mockResolvedValue({ success: false, error: "Try again later" });
  const { result } = mount(null);
  act(() => result.current.handleOpenGenerateModal());
  act(() => result.current.generateModalProps.onThemeNameChange("   "));
  await act(async () => result.current.generateModalProps.onGenerate());
  expect(mocks.generateTheme).not.toHaveBeenCalled();

  act(() => {
    result.current.generateModalProps.onThemeNameChange("Animals");
    result.current.generateModalProps.onThemePromptChange("pets only");
  });
  await act(async () => result.current.generateModalProps.onGenerate());
  expect(result.current.generateModalProps).toMatchObject({
    isOpen: true, isGenerating: false, error: "Try again later", themeName: "Animals", themePrompt: "pets only",
  });
  expect(result.current.viewMode).toBe(VIEW_MODES.LIST);
});

it("appends the kept extra words, duplicates included, and returns to the theme", async () => {
  mocks.generateMoreWords.mockResolvedValue({ success: true, data: [entry("Cat"), entry("dog"), entry("fish")] });
  const { result } = mount();
  await act(async () => result.current.generateMoreModalProps.onGenerate());
  expect(mocks.generateMoreWords).toHaveBeenCalledExactlyOnceWith({
    themeName: "ANIMALS", wordType: "nouns", count: 10, existingWords: ["cat"],
  });
  expect(result.current.viewMode).toBe(VIEW_MODES.PICK_AND_PRUNE_REVIEW);
  expect(result.current.pickAndPruneReviewProps.reviewKind).toBe("existing-theme");
  expect(result.current.discardPickAndPruneProps.reviewKind).toBe("existing-theme");
  expect(result.current.pickAndPruneReviewProps.activeItems[2]).toEqual({ index: 2, english: "fish", spanish: "el fish" });

  act(() => result.current.pickAndPruneReviewProps.onRemove(2));
  act(() => result.current.pickAndPruneReviewProps.onContinue());
  expect(result.current.localWords.map((word) => word.word)).toEqual(["cat", "Cat", "dog"]);
  expect(result.current.viewMode).toBe(VIEW_MODES.DETAIL);
  expect(openDraft).not.toHaveBeenCalled();
});

it("clears an add-word failure when the word is corrected and sends nothing for a blank word", async () => {
  mocks.addWord.mockResolvedValue({ success: false, error: "Not a noun" });
  const { result } = mount();
  act(() => result.current.openAddWord());
  act(() => result.current.addWordModalProps.onInputChange("  "));
  await act(async () => result.current.addWordModalProps.onAdd());
  expect(mocks.addWord).not.toHaveBeenCalled();
  act(() => result.current.addWordModalProps.onInputChange("run"));
  await act(async () => result.current.addWordModalProps.onAdd());
  expect(result.current.addWordModalProps).toMatchObject({ isOpen: true, newWordInput: "run", error: "Not a noun" });
  act(() => result.current.addWordModalProps.onInputChange("runner"));
  expect(result.current.addWordModalProps.error).toBeNull();
});

it.each([
  [undefined, "Credits are still loading. Try again."],
  [null, "Please sign in to generate more words."],
  [{ llmCreditsRemaining: LLM_GENERATE_MORE_WORDS_CREDITS - 1 }, "You are out of AI generation credits."],
])("refuses generation the user cannot pay for: %j", async (user, message) => {
  mocks.currentUser = user;
  const { result } = mount();
  act(() => result.current.openGenerateMore());
  expect(result.current.generateMoreModalProps.isOpen).toBe(false);
  await act(async () => result.current.generateMoreModalProps.onGenerate());
  expect(mocks.toastError.mock.calls).toEqual([[message], [message]]);
  expect(mocks.generateMoreWords).not.toHaveBeenCalled();
});
