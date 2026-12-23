import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import type { Id } from "@/convex/_generated/dataModel";
import type { WordEntry } from "@/lib/types";
import { ThemeDetail, type ThemeDetailTheme } from "@/app/themes/components/ThemeDetail";
import { draftLanguageBar } from "@/tests/testUtils/languageFixtures";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    back: vi.fn(),
  }),
}));

const baseTheme = {
  _id: "theme_1" as Id<"themes">,
  _creationTime: Date.now(),
  name: "ANIMALS",
  description: "Generated theme for animals",
  contentType: "word" as const,
  wordType: "nouns" as const,
  words: [],
  createdAt: Date.now(),
  visibility: "private" as const,
  isOwner: true,
  canEdit: true,
};

function makeProps(overrides?: Partial<ComponentProps<typeof ThemeDetail>>) {
  const handlers = {
    onThemeNameChange: vi.fn(),
    onDeleteWord: vi.fn(),
    onEditWord: vi.fn(),
    onSave: vi.fn(),
    onCancel: vi.fn(),
    onOpenAddWord: vi.fn(),
    onOpenGenerateMore: vi.fn(),
    onVisibilityChange: vi.fn(),
    onFriendsCanEditChange: vi.fn(),
    onGenerateTTS: vi.fn(),
    onPlayWordTTS: vi.fn(),
  };

  const props: ComponentProps<typeof ThemeDetail> = {
    theme: baseTheme as ThemeDetailTheme,
    languageBar: draftLanguageBar("words"),
    localWords: [
      {
        word: "cat",
        answer: "kocka",
        wrongAnswers: ["strom", "auto", "more"],
      },
    ],
    isSaving: false,
    visibility: "private",
    isUpdatingVisibility: false,
    friendsCanEdit: false,
    isUpdatingFriendsCanEdit: false,
    isGeneratingTTS: false,
    isTTSUpToDate: true,
    playingWordKey: null,
    ...handlers,
    ...overrides,
  };

  render(<ThemeDetail {...props} />);
  return { props, ...handlers };
}

describe("ThemeDetail behavior", () => {
  it("renders read-only mode with owner label and back button", () => {
    const { onCancel } = makeProps({
      theme: {
        ...baseTheme,
        isOwner: false,
        canEdit: false,
        ownerNickname: "Alex",
        ownerDiscriminator: 12,
      } as ThemeDetailTheme,
    });

    expect(screen.queryByTestId("theme-save")).toBeNull();
    expect(screen.getByText("by Alex#12")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("theme-back"));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("edits theme name and saves uppercase value with Enter", () => {
    const { onThemeNameChange } = makeProps();

    fireEvent.click(screen.getByText("ANIMALS"));
    fireEvent.change(screen.getByTestId("theme-name-input"), {
      target: { value: "new animals" },
    });
    fireEvent.keyDown(screen.getByTestId("theme-name-input"), { key: "Enter" });

    expect(onThemeNameChange).toHaveBeenCalledWith("NEW ANIMALS");
  });

  it("cancels theme name editing on Escape", () => {
    const { onThemeNameChange } = makeProps();

    fireEvent.click(screen.getByText("ANIMALS"));
    fireEvent.change(screen.getByTestId("theme-name-input"), {
      target: { value: "new animals" },
    });
    fireEvent.keyDown(screen.getByTestId("theme-name-input"), { key: "Escape" });

    expect(onThemeNameChange).not.toHaveBeenCalled();
  });

  it("triggers visibility and friends-can-edit toggles", () => {
    const { onVisibilityChange, onFriendsCanEditChange } = makeProps({
      visibility: "shared",
      friendsCanEdit: false,
    });

    fireEvent.click(screen.getByTestId("theme-visibility-private"));
    fireEvent.click(screen.getByTestId("theme-visibility-shared"));
    fireEvent.click(screen.getByTestId("theme-friends-can-edit"));

    expect(onVisibilityChange).toHaveBeenCalledWith("private");
    expect(onVisibilityChange).toHaveBeenCalledWith("shared");
    expect(onFriendsCanEditChange).toHaveBeenCalledWith(true);
  });

  it("triggers add and generate actions from utility buttons", () => {
    const { onOpenAddWord, onOpenGenerateMore } = makeProps();

    fireEvent.click(screen.getByTestId("theme-add-word"));
    fireEvent.click(screen.getByTestId("theme-generate"));

    expect(onOpenAddWord).toHaveBeenCalledTimes(1);
    expect(onOpenGenerateMore).toHaveBeenCalledTimes(1);
  });

  it("shows the irregular marker legend only for verb themes", () => {
    makeProps();

    expect(screen.queryByText("= Irregular verb")).toBeNull();

    makeProps({
      theme: {
        ...baseTheme,
        wordType: "adjectives",
      } as ThemeDetailTheme,
    });

    expect(screen.queryByText("= Irregular verb")).toBeNull();

    makeProps({
      theme: {
        ...baseTheme,
        wordType: "verbs",
      } as ThemeDetailTheme,
    });

    expect(screen.getByText("= Irregular verb")).toBeInTheDocument();
  });

  it("routes word card actions to callbacks", () => {
    const onEditWord = vi.fn();
    const onDeleteWord = vi.fn();
    const onPlayWordTTS = vi.fn();
    const storageId = "storage_1" as Id<"_storage">;

    makeProps({
      onEditWord,
      onDeleteWord,
      onPlayWordTTS,
      localWords: [
        {
          word: "cat",
          answer: "kocka",
          wrongAnswers: ["strom", "auto", "more"],
          ttsStorageId: storageId,
        },
      ],
    });

    fireEvent.click(screen.getByTestId("theme-word-0-word"));
    fireEvent.click(screen.getByTestId("theme-word-0-answer"));
    fireEvent.click(screen.getByTestId("theme-word-0-wrong-0"));
    fireEvent.click(screen.getByTestId("theme-word-0-delete"));
    fireEvent.click(screen.getByTestId("theme-word-0-play-tts"));

    expect(onEditWord).toHaveBeenCalledWith(0, "word");
    expect(onEditWord).toHaveBeenCalledWith(0, "answer");
    expect(onEditWord).toHaveBeenCalledWith(0, "wrong", 0);
    expect(onDeleteWord).toHaveBeenCalledWith(0);
    expect(onPlayWordTTS).toHaveBeenCalledWith(0, "kocka", storageId);
  });

  it("disables save and shows warning when theme has duplicate words", () => {
    const duplicatedWords: WordEntry[] = [
      {
        word: "cat",
        answer: "kocka",
        wrongAnswers: ["strom", "auto", "more"],
      },
      {
        word: "cat",
        answer: "macka",
        wrongAnswers: ["rieka", "hora", "cesta"],
      },
    ];

    makeProps({ localWords: duplicatedWords });

    expect(screen.getByTestId("theme-save")).toBeDisabled();
    expect(screen.getByText("Fix highlighted words to enable saving.")).toBeInTheDocument();
    expect(screen.getByTestId("theme-word-0-issue-badge")).toHaveTextContent("Issue");
    expect(screen.getByTestId("theme-word-0-issue-message")).toHaveTextContent("Duplicate word");
    expect(screen.getByTestId("theme-word-0-word")).toHaveAttribute("data-invalid", "true");
    expect(screen.getByTestId("theme-word-0-answer")).toHaveAttribute("data-invalid", "false");
    expect(screen.getByTestId("theme-word-0-wrong-0")).toHaveAttribute("data-invalid", "false");
  });

  it("highlights matching answer conflicts on the exact answer and wrong fields", () => {
    makeProps({
      localWords: [
        {
          word: "cat",
          answer: "kocka",
          wrongAnswers: ["KOCKA", "auto", "more"],
        },
      ],
    });

    expect(screen.getByTestId("theme-word-0-issue-message")).toHaveTextContent(
      "Wrong answer matches correct answer"
    );
    expect(screen.getByTestId("theme-word-0-answer")).toHaveAttribute("data-invalid", "true");
    expect(screen.getByTestId("theme-word-0-wrong-0")).toHaveAttribute("data-invalid", "true");
    expect(screen.getByTestId("theme-word-0-wrong-1")).toHaveAttribute("data-invalid", "false");
    expect(screen.getByTestId("theme-word-0-wrong-2")).toHaveAttribute("data-invalid", "false");
  });

  it("highlights only duplicate wrong answers when wrong choices repeat", () => {
    makeProps({
      localWords: [
        {
          word: "cat",
          answer: "kocka",
          wrongAnswers: ["strom", " STROM ", "more"],
        },
      ],
    });

    expect(screen.getByTestId("theme-word-0-issue-message")).toHaveTextContent(
      "Duplicate wrong answers"
    );
    expect(screen.getByTestId("theme-word-0-answer")).toHaveAttribute("data-invalid", "false");
    expect(screen.getByTestId("theme-word-0-wrong-0")).toHaveAttribute("data-invalid", "true");
    expect(screen.getByTestId("theme-word-0-wrong-1")).toHaveAttribute("data-invalid", "true");
    expect(screen.getByTestId("theme-word-0-wrong-2")).toHaveAttribute("data-invalid", "false");
  });

  it("shows the highest-priority card message while keeping all offending fields highlighted", () => {
    makeProps({
      localWords: [
        {
          word: "cat",
          answer: "kocka",
          wrongAnswers: ["KOCKA", "auto", "more"],
        },
        {
          word: "cat",
          answer: "macka",
          wrongAnswers: ["rieka", "hora", "cesta"],
        },
      ],
    });

    expect(screen.getByTestId("theme-word-0-issue-message")).toHaveTextContent("Duplicate word");
    expect(screen.getByTestId("theme-word-0-word")).toHaveAttribute("data-invalid", "true");
    expect(screen.getByTestId("theme-word-0-answer")).toHaveAttribute("data-invalid", "true");
    expect(screen.getByTestId("theme-word-0-wrong-0")).toHaveAttribute("data-invalid", "true");
  });
});

it("keeps read-only word fields and unavailable audio disabled", () => {
  const onEditWord = vi.fn();
  const onPlayWordTTS = vi.fn();
  makeProps({ theme: { ...baseTheme, isOwner: false, canEdit: false }, onEditWord, onPlayWordTTS });
  for (const field of ["word", "answer", "wrong-0", "play-tts"]) {
    const button = screen.getByTestId(`theme-word-0-${field}`) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
  }
  expect(screen.queryByTestId("theme-word-0-delete")).toBeNull();
  expect(onEditWord).not.toHaveBeenCalled();
  expect(onPlayWordTTS).not.toHaveBeenCalled();
});

it("shows the playing indicator and routes playback for the selected saved word", () => {
  const onPlayWordTTS = vi.fn();
  const storageId = "saved_audio" as Id<"_storage">;
  makeProps({ playingWordKey: "theme-word-tts-0", onPlayWordTTS, localWords: [{ word: "cat", answer: "gato", wrongAnswers: ["perro", "casa", "mesa"], ttsStorageId: storageId }] });
  const button = screen.getByTestId("theme-word-0-play-tts");
  expect(button.querySelectorAll("path")).toHaveLength(1);
  fireEvent.click(button);
  expect(onPlayWordTTS).toHaveBeenCalledExactlyOnceWith(0, "gato", storageId);
});

it("leaves out the word list and its audio while a language has no words yet", () => {
  makeProps({ localWords: [] });
  expect(screen.queryByTestId("theme-word-card-0")).toBeNull();
  expect(screen.queryByTestId("theme-generate-tts")).toBeNull();
});
