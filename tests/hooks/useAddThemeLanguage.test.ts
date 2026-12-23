import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAddThemeLanguage } from "@/app/themes/hooks/useAddThemeLanguage";
import { getMissingTranslations } from "@/app/themes/lib/themeLanguages";
import { MAX_ADD_LANGUAGE_ITEM_COUNT } from "@/lib/generate/constants";
import type { ReferenceTranslation } from "@/lib/generate/prompts";
import { projectThemeWords, toEditedRows } from "@/lib/themes/languageVersions";
import {
  MULTILINGUAL_SENTENCES,
  MULTILINGUAL_WORDS,
  withoutLanguage,
} from "@/tests/testUtils/multilingualThemes";

const requestRows = vi.fn();
const appendRows = vi.fn();
const ensureCredits = vi.fn();
const references: ReferenceTranslation[] = [{ english: "bread", language: "es", translation: "el pan" }];

function mount(missingTranslations = references, editorKey = "theme:de") {
  return renderHook((props) => useAddThemeLanguage({ ...props, requestRows, appendRows, ensureCredits }), {
    initialProps: { missingTranslations, editorKey },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  ensureCredits.mockReturnValue(true);
});

describe("useAddThemeLanguage", () => {
  it("puts the drafted rows in the editor for review", async () => {
    requestRows.mockResolvedValue({ success: true, data: ["row"] });
    const { result } = mount();
    await act(() => result.current.addNextBatch());
    expect(requestRows).toHaveBeenCalledExactlyOnceWith(references);
    expect(appendRows).toHaveBeenCalledExactlyOnceWith(["row"]);
    expect(result.current).toMatchObject({ isAdding: false, error: null });
  });

  it("asks for one batch at a time", async () => {
    requestRows.mockResolvedValue({ success: true, data: [] });
    const many = Array.from({ length: MAX_ADD_LANGUAGE_ITEM_COUNT + 3 }, () => references[0]);
    const { result } = mount(many);
    await act(() => result.current.addNextBatch());
    expect(requestRows.mock.calls[0][0]).toHaveLength(MAX_ADD_LANGUAGE_ITEM_COUNT);
  });

  it("does nothing without credits or without missing items", async () => {
    const { result, rerender } = mount();
    ensureCredits.mockReturnValue(false);
    await act(() => result.current.addNextBatch());
    ensureCredits.mockReturnValue(true);
    rerender({ missingTranslations: [], editorKey: "theme:de" });
    await act(() => result.current.addNextBatch());
    expect(requestRows).not.toHaveBeenCalled();
  });

  it("keeps the editor as it is and shows why a batch failed", async () => {
    requestRows.mockResolvedValueOnce({ success: false, error: "Busy" });
    const { result } = mount();
    await act(() => result.current.addNextBatch());
    expect(result.current.error).toBe("Busy");
    requestRows.mockRejectedValueOnce(new Error("Offline"));
    await act(() => result.current.addNextBatch());
    expect(result.current.error).toBe("Offline");
    expect(appendRows).not.toHaveBeenCalled();
  });

  it("drops a late answer when another language was opened meanwhile", async () => {
    let answer!: (result: unknown) => void;
    requestRows.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result, rerender } = mount();
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.addNextBatch();
    });
    expect(result.current.isAdding).toBe(true);
    rerender({ missingTranslations: references, editorKey: "theme:fr" });
    await act(async () => {
      answer({ success: true, data: ["row"] });
      await pending;
    });
    expect(appendRows).not.toHaveBeenCalled();
    expect(result.current.isAdding).toBe(false);
  });
});

describe("getMissingTranslations", () => {
  it("lists what a language still needs, with a translation that settles the meaning", () => {
    const words = withoutLanguage(MULTILINGUAL_WORDS, "de", 1);
    const theme = { contentType: "word" as const, words };
    const rows = toEditedRows(projectThemeWords(words, "de"));
    const missing = getMissingTranslations(theme, rows, "de");
    expect(missing).toEqual([
      { english: words[1].word, language: "es", translation: words[1].versions.es!.answer },
    ]);
    // Once drafted into the editor it no longer counts as missing.
    const drafted = [...rows, { word: words[1].word, answer: "x", wrongAnswers: [] }];
    expect(getMissingTranslations(theme, drafted, "de")).toEqual([]);
  });

  it("does the same for sentences", () => {
    const sentenceRounds = withoutLanguage(MULTILINGUAL_SENTENCES, "fr");
    expect(getMissingTranslations({ contentType: "sentence", sentenceRounds }, [], "fr")).toEqual([
      {
        english: sentenceRounds[0].englishPrompt,
        language: "es",
        translation: sentenceRounds[0].versions.es!.targetSentence,
      },
    ]);
  });
});
