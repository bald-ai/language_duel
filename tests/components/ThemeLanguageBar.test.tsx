import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RenameLanguagesModal } from "@/app/themes/components/RenameLanguagesModal";
import {
  ThemeLanguageBar,
  type ThemeLanguageBarProps,
} from "@/app/themes/components/ThemeLanguageBar";
import { MAX_ADD_LANGUAGE_ITEM_COUNT } from "@/lib/generate/constants";
import { draftLanguageBar } from "@/tests/testUtils/languageFixtures";

const prompts = (count: number) => Array.from({ length: count }, (_, index) => `word ${index}`);

function renderBar(props: Partial<ThemeLanguageBarProps> = {}) {
  const onSelectLanguage = vi.fn();
  const onAddNextBatch = vi.fn();
  render(
    <ThemeLanguageBar
      {...draftLanguageBar("words")}
      progress={[
        { language: "es", writtenCount: 20, itemCount: 20 },
        { language: "fr", writtenCount: 8, itemCount: 20 },
        { language: "de", writtenCount: 0, itemCount: 20 },
      ]}
      onSelectLanguage={onSelectLanguage}
      onAddNextBatch={onAddNextBatch}
      {...props}
    />
  );
  return { onSelectLanguage, onAddNextBatch };
}

describe("ThemeLanguageBar", () => {
  it("shows how far each language is and opens the chosen one", () => {
    const { onSelectLanguage } = renderBar();
    expect(screen.getByTestId("theme-language-es")).toHaveTextContent("Spanish");
    expect(screen.getByTestId("theme-language-fr")).toHaveTextContent("French 8/20");
    expect(screen.getByTestId("theme-language-de")).toHaveTextContent("+ German");
    fireEvent.click(screen.getByTestId("theme-language-de"));
    expect(onSelectLanguage).toHaveBeenCalledExactlyOnceWith("de");
  });

  it("keeps the open language while there are unsaved changes", () => {
    renderBar({ hasUnsavedChanges: true });
    expect(screen.getByTestId("theme-language-fr")).toBeDisabled();
    expect(screen.getByText("Save to switch language.")).toBeInTheDocument();
  });

  it("lets a read-only viewer open only written languages, without the AI button", () => {
    renderBar({ canEdit: false, language: "fr", missingPrompts: prompts(12) });
    expect(screen.getByTestId("theme-language-es")).toBeEnabled();
    expect(screen.getByTestId("theme-language-de")).toBeDisabled();
    expect(screen.getByTestId("theme-language-gap")).toHaveTextContent("French is missing for 12 of 20 words");
    expect(screen.queryByTestId("theme-language-add-batch")).not.toBeInTheDocument();
  });

  it("tells a read-only viewer how to get a missing language", () => {
    renderBar({ canEdit: false });
    expect(screen.getByTestId("theme-language-read-only-note")).toHaveTextContent("duplicate this theme");
  });

  it("does not suggest a copy when every language is written, or to someone who can edit", () => {
    const written = (["es", "fr", "de"] as const).map((language) => ({ language, writtenCount: 20, itemCount: 20 }));
    renderBar({ canEdit: false, progress: written });
    expect(screen.queryByTestId("theme-language-read-only-note")).not.toBeInTheDocument();
    cleanup();
    renderBar();
    expect(screen.queryByTestId("theme-language-read-only-note")).not.toBeInTheDocument();
  });

  it("offers one batch at a time and says what it costs", () => {
    const { onAddNextBatch } = renderBar({
      language: "de",
      missingPrompts: prompts(MAX_ADD_LANGUAGE_ITEM_COUNT + 5),
      creditsPerBatch: 7,
    });
    const button = screen.getByTestId("theme-language-add-batch");
    expect(button).toHaveTextContent(
      `Write the next ${MAX_ADD_LANGUAGE_ITEM_COUNT} with AI (7 credits)`
    );
    fireEvent.click(button);
    expect(onAddNextBatch).toHaveBeenCalledOnce();
  });

  it("lists what is still to be written", () => {
    renderBar({ language: "de", missingPrompts: ["dog", "cat", "horse"] });
    expect(screen.getByTestId("theme-language-missing")).toHaveTextContent("dog · cat · horse");
  });

  it("shows why a batch failed", () => {
    renderBar({ language: "de", missingPrompts: ["dog"], addLanguageError: "The AI is busy" });
    expect(screen.getByRole("alert")).toHaveTextContent("The AI is busy");
  });

  it("explains that a draft has to be saved first", () => {
    renderBar({ progress: null, language: "de" });
    expect(screen.getByTestId("theme-language-draft-note")).toHaveTextContent(
      "This theme starts in German. Save it to add more languages."
    );
  });
});

describe("RenameLanguagesModal", () => {
  it("asks what should happen to the other languages", () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    render(
      <RenameLanguagesModal
        languages={["fr", "de"]}
        itemLabel="words"
        onSave={onSave}
        onCancel={onCancel}
      />
    );
    expect(screen.getByText(/also written in French and German/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("theme-rename-keep"));
    fireEvent.click(screen.getByTestId("theme-rename-remove"));
    fireEvent.click(screen.getByTestId("theme-rename-cancel"));
    expect(onSave.mock.calls).toEqual([[true], [false]]);
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("is closed when no other language is affected", () => {
    const { container } = render(
      <RenameLanguagesModal languages={[]} itemLabel="words" onSave={vi.fn()} onCancel={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
