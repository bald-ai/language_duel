import { useState } from "react";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getFunctionName } from "convex/server";
import { type DeleteConfirmState, type WordThemeDraft, useThemeDetailController } from "@/app/themes/hooks/useThemeDetailController";
import type { useThemeActions } from "@/app/themes/hooks/useThemeActions";
import type { ViewMode } from "@/app/themes/constants";
import type { ThemeWithOwner } from "@/convex/themes";
import type { Id } from "@/convex/_generated/dataModel";
const mocks = vi.hoisted(() => ({ visibility: vi.fn(), edit: vi.fn(), generateAudio: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock("@/hooks/useTTS", () => ({ useTTS: () => ({ playTTS: vi.fn(), playingWordKey: null }) }));
vi.mock("convex/react", () => ({ useAction: () => mocks.generateAudio, useConvex: () => ({ query: vi.fn() }), useMutation: (ref: Parameters<typeof getFunctionName>[0]) => getFunctionName(ref).endsWith("updateThemeVisibility") ? mocks.visibility : mocks.edit }));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }));
const word = { word: "cat", answer: "gato", wrongAnswers: ["perro", "pez", "ave", "oso", "vaca", "caballo"] };
const theme: ThemeWithOwner = { _id: "theme" as Id<"themes">, _creationTime: 1, createdAt: 1, ownerId: "user" as Id<"users">, contentType: "word", name: "Animals", description: "Animal names", words: [word], wordType: "nouns", visibility: "private", friendsCanEdit: false, isOwner: true, canEdit: true };
const draft: WordThemeDraft = { name: "Draft", description: "Draft description", words: [word], wordType: "nouns", visibility: "private", friendsCanEdit: false, saveRequestId: "save-id" };
function actions(overrides: Partial<ReturnType<typeof useThemeActions>> = {}): ReturnType<typeof useThemeActions> {
  return { isSaving: false, deletingThemeId: null, duplicatingThemeId: null, create: vi.fn().mockResolvedValue({ ok: true }), update: vi.fn().mockResolvedValue({ ok: true }), remove: vi.fn(), duplicate: vi.fn(), ...overrides };
}
function mount(themeActions = actions()) {
  const hook = renderHook(() => {
    const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState | null>(null);
    const [viewMode, setViewMode] = useState<ViewMode>("list");
    return { ...useThemeDetailController({ setDeleteConfirm, setViewMode, themeActions }), deleteConfirm, viewMode };
  });
  return { ...hook, themeActions };
}
beforeEach(() => { vi.resetAllMocks(); mocks.visibility.mockResolvedValue(undefined); mocks.edit.mockResolvedValue(undefined); });
describe("word theme detail controller", () => {
  it("opens a saved theme and tracks local word edits", () => {
    const h = mount();
    expect(h.result.current.selectedTheme).toBeNull(); expect(h.result.current.hasUnsavedChanges).toBe(false);
    act(() => h.result.current.openTheme(theme));
    expect(h.result.current.selectedTheme).toMatchObject(theme); expect(h.result.current.localWords).toEqual([word]);
    expect(h.result.current.viewMode).toBe("detail"); expect(h.result.current.selectedWordType).toBe("nouns");
    expect(h.result.current.hasUnsavedChanges).toBe(false);
    act(() => h.result.current.setLocalWords([{ ...word, answer: "el gato" }]));
    expect(h.result.current.hasUnsavedChanges).toBe(true);
  });
  it("edits draft name and sharing locally before creating it", async () => {
    const h = mount(); act(() => h.result.current.openDraft(draft));
    act(() => h.result.current.handleThemeNameChange("Renamed draft"));
    await act(async () => h.result.current.handleVisibilityChange("shared"));
    await act(async () => h.result.current.handleFriendsCanEditChange(true));
    expect(h.result.current.selectedTheme).toMatchObject({ name: "Renamed draft", visibility: "shared", friendsCanEdit: true });
    expect(h.result.current.hasUnsavedChanges).toBe(true);
    expect(mocks.visibility).not.toHaveBeenCalled(); expect(mocks.edit).not.toHaveBeenCalled();
    await act(async () => h.result.current.handleSaveTheme());
    expect(h.themeActions.create).toHaveBeenCalledExactlyOnceWith({ ...draft, contentType: "word", name: "Renamed draft", visibility: "shared", friendsCanEdit: true });
    expect(h.result.current.selectedTheme).toBeNull(); expect(h.result.current.localWords).toEqual([]); expect(h.result.current.viewMode).toBe("list");
    expect(mocks.success).toHaveBeenCalledWith("Theme created successfully");
  });
  it("saves changed saved-theme content with its existing identifier", async () => {
    const h = mount(); act(() => h.result.current.openTheme(theme));
    act(() => h.result.current.handleThemeNameChange("Renamed"));
    await act(async () => h.result.current.handleSaveTheme());
    expect(h.themeActions.update).toHaveBeenCalledExactlyOnceWith({ themeId: theme._id, name: "Renamed", words: [word] });
    expect(h.result.current.selectedTheme).toBeNull(); expect(h.result.current.localWords).toEqual([]);
  });
  it.each(["draft", "saved"])("keeps a %s open after failed persistence", async kind => {
    const create = vi.fn().mockResolvedValue({ ok: false, error: "Save rejected" });
    const update = vi.fn().mockResolvedValue({ ok: false, error: "Save rejected" });
    const h = mount(actions({ create, update }));
    if (kind === "draft") act(() => h.result.current.openDraft(draft)); else act(() => h.result.current.openTheme(theme));
    await act(async () => h.result.current.handleSaveTheme());
    expect(mocks.error).toHaveBeenCalledWith("Save rejected"); expect(h.result.current.selectedTheme).not.toBeNull(); expect(h.result.current.localWords).toEqual([word]);
  });
  it("counts a renamed saved theme as unsaved, so generating audio cannot drop the new name", async () => {
    const h = mount(); act(() => h.result.current.openTheme(theme));
    act(() => h.result.current.handleThemeNameChange("Renamed"));
    expect(h.result.current.hasUnsavedChanges).toBe(true);
    await act(async () => h.result.current.audio.generateTTS());
    expect(mocks.generateAudio).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledWith("Save your theme changes first, then generate TTS");
    act(() => h.result.current.handleThemeNameChange(theme.name));
    expect(h.result.current.hasUnsavedChanges).toBe(false);
  });
  it("applies a late sharing answer only to the theme it was made for", async () => {
    const h = mount(); act(() => h.result.current.openTheme(theme));
    let finish!: () => void;
    mocks.visibility.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
    let pending!: Promise<void>;
    act(() => { pending = h.result.current.handleVisibilityChange("shared"); });
    act(() => h.result.current.openTheme({ ...theme, _id: "other" as Id<"themes"> }));
    await act(async () => { finish(); await pending; });
    expect(h.result.current.selectedTheme?.visibility).toBe("private");
  });
  it("ignores save while another save runs", async () => {
    const h = mount(actions({ isSaving: true })); act(() => h.result.current.openDraft(draft));
    await act(async () => h.result.current.handleSaveTheme());
    expect(h.themeActions.create).not.toHaveBeenCalled(); expect(h.themeActions.update).not.toHaveBeenCalled();
  });
  it("rejects empty content before persistence", async () => {
    const h = mount(); act(() => h.result.current.openTheme(theme)); act(() => h.result.current.setLocalWords([]));
    await act(async () => h.result.current.handleSaveTheme());
    expect(mocks.error).toHaveBeenCalledOnce(); expect(h.themeActions.update).not.toHaveBeenCalled(); expect(h.result.current.selectedTheme).not.toBeNull();
  });
  it("ignores sharing and save without an editable owned theme", async () => {
    const h = mount();
    act(() => h.result.current.handleThemeNameChange("ignored"));
    await act(async () => { await h.result.current.handleVisibilityChange("shared"); await h.result.current.handleFriendsCanEditChange(true); await h.result.current.handleSaveTheme(); });
    act(() => h.result.current.openTheme({ ...theme, isOwner: false, canEdit: false }));
    await act(async () => { await h.result.current.handleVisibilityChange("shared"); await h.result.current.handleFriendsCanEditChange(true); await h.result.current.handleSaveTheme(); });
    act(() => h.result.current.handleDeleteWord(0));
    expect(mocks.visibility).not.toHaveBeenCalled(); expect(mocks.edit).not.toHaveBeenCalled(); expect(h.themeActions.update).not.toHaveBeenCalled(); expect(h.result.current.deleteConfirm).toBeNull();
  });
  it("persists both sharing fields and updates the selected view", async () => {
    const h = mount(); act(() => h.result.current.openTheme(theme));
    await act(async () => { await h.result.current.handleVisibilityChange("shared"); });
    expect(mocks.visibility).toHaveBeenCalledExactlyOnceWith({ themeId: theme._id, visibility: "shared" });
    await act(async () => h.result.current.handleFriendsCanEditChange(true));
    expect(mocks.edit).toHaveBeenCalledExactlyOnceWith({ themeId: theme._id, friendsCanEdit: true });
    expect(h.result.current.selectedTheme).toMatchObject({ visibility: "shared", friendsCanEdit: true });
    await act(async () => h.result.current.handleFriendsCanEditChange(false));
    expect(mocks.success).toHaveBeenLastCalledWith("Theme is now view-only for friends");
  });
  it.each(["visibility", "edit"] as const)("clears the pending %s flag and reports failed writes", async field => {
    const h = mount(); act(() => h.result.current.openTheme(theme));
    let reject!: (error: Error) => void;
    mocks[field].mockImplementation(() => new Promise((_, fail) => { reject = fail; }));
    let pending!: Promise<void>;
    act(() => { pending = field === "visibility" ? h.result.current.handleVisibilityChange("shared") : h.result.current.handleFriendsCanEditChange(true); });
    expect(field === "visibility" ? h.result.current.isUpdatingVisibility : h.result.current.isUpdatingFriendsCanEdit).toBe(true);
    await act(async () => { reject(new Error("Sharing failed")); await pending; });
    expect(mocks.error).toHaveBeenCalledWith("Sharing failed"); expect(h.result.current.isUpdatingVisibility).toBe(false); expect(h.result.current.isUpdatingFriendsCanEdit).toBe(false);
    expect(h.result.current.selectedTheme).toMatchObject({ visibility: "private", friendsCanEdit: false });
  });
  it("requests deletion and removes only the confirmed word", () => {
    const h = mount(); act(() => h.result.current.openTheme(theme));
    act(() => h.result.current.handleDeleteTheme(theme._id, theme.name));
    expect(h.result.current.deleteConfirm).toEqual({ type: "theme", themeId: theme._id, themeName: theme.name });
    act(() => h.result.current.setLocalWords([word, { ...word, word: "dog" }]));
    act(() => h.result.current.handleDeleteWord(99));
    act(() => h.result.current.handleDeleteWord(0));
    expect(h.result.current.deleteConfirm).toEqual({ type: "word", wordIndex: 0, wordName: "cat" });
    act(() => h.result.current.confirmDeleteWord(null)); expect(h.result.current.localWords).toHaveLength(2);
    act(() => h.result.current.confirmDeleteWord(h.result.current.deleteConfirm));
    expect(h.result.current.localWords.map(w => w.word)).toEqual(["dog"]); expect(h.result.current.deleteConfirm).toBeNull();
  });
  it("returns to the list when the theme is closed", () => {
    const h = mount(); act(() => h.result.current.openTheme(theme));
    act(() => h.result.current.closeTheme());
    expect(h.result.current.selectedTheme).toBeNull(); expect(h.result.current.localWords).toEqual([]);
    expect(h.result.current.viewMode).toBe("list");
  });
});
