import { useState } from "react";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import { useThemeAudio } from "@/app/themes/hooks/useThemeAudio";

const mocks = vi.hoisted(() => ({ generate: vi.fn(), query: vi.fn(), play: vi.fn(), success: vi.fn(), warning: vi.fn(), error: vi.fn() }));
const client = { query: mocks.query };
vi.mock("convex/react", () => ({ useAction: () => mocks.generate, useConvex: () => client }));
vi.mock("sonner", () => ({ toast: { success: mocks.success, warning: mocks.warning, error: mocks.error } }));
vi.mock("@/hooks/useTTS", () => ({ useTTS: () => ({ playTTS: mocks.play, playingWordKey: "2" }) }));

const themeId = "theme" as Id<"themes">;
const otherThemeId = "other" as Id<"themes">;
const generated = { totalMissing: 1, applied: 1, failed: 0, skippedStale: 0, skippedForCredits: 0, alreadyUpToDate: false };
const refreshed = { _id: themeId, name: "ANIMALS" };
const onRefreshed = vi.fn();

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
interface OpenTheme { themeId: Id<"themes"> | null; canGenerate: boolean; hasUnsavedChanges: boolean }
const saved: OpenTheme = { themeId, canGenerate: true, hasUnsavedChanges: false };
function useHarness(initial: OpenTheme) {
  const [openTheme, setOpenTheme] = useState(initial);
  return { ...useThemeAudio({ ...openTheme, itemLabel: "words", onRefreshed }), setOpenTheme };
}
const mount = (initial: OpenTheme = saved) => renderHook(() => useHarness(initial));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.generate.mockResolvedValue(generated);
  mocks.query.mockResolvedValue(refreshed);
});

it("hands over the stored theme and reports success", async () => {
  const { result } = mount();
  await act(async () => result.current.generateTTS());
  expect(mocks.generate).toHaveBeenCalledExactlyOnceWith({ themeId });
  expect(mocks.query).toHaveBeenCalledWith(expect.anything(), { themeId });
  expect(onRefreshed).toHaveBeenCalledExactlyOnceWith(refreshed);
  expect(mocks.success).toHaveBeenCalledWith("Generated TTS for 1 words");
  expect(result.current.isGeneratingTTS).toBe(false);
});

it.each(["failed", "skippedStale", "skippedForCredits"])("reports %s with applied and requested counts", async field => {
  mocks.generate.mockResolvedValue({ ...generated, totalMissing: 2, [field]: 1 });
  const { result } = mount();
  await act(async () => result.current.generateTTS());
  expect(mocks.warning).toHaveBeenCalledWith("TTS generated with issues. Applied 1/2.");
  expect(mocks.success).not.toHaveBeenCalled();
});

it("reports already-current audio even if a theme refresh is unavailable", async () => {
  mocks.generate.mockResolvedValue({ ...generated, alreadyUpToDate: true });
  mocks.query.mockResolvedValue(null);
  const { result } = mount();
  await act(async () => result.current.generateTTS());
  expect(onRefreshed).not.toHaveBeenCalled();
  expect(mocks.success).toHaveBeenCalledWith("TTS is already up to date");
});

it.each(["generate", "query"] as const)("reports a current %s failure and releases pending state", async stage => {
  mocks[stage].mockRejectedValue(new Error("Service unavailable"));
  const { result } = mount();
  await act(async () => result.current.generateTTS());
  expect(mocks.error).toHaveBeenCalledWith("Service unavailable");
  expect(result.current.isGeneratingTTS).toBe(false);
  expect(onRefreshed).not.toHaveBeenCalled();
});

it("ignores a theme the user cannot edit and requires saved content", async () => {
  const { result } = mount({ ...saved, canGenerate: false });
  await act(async () => result.current.generateTTS());
  expect(mocks.error).not.toHaveBeenCalled();
  act(() => result.current.setOpenTheme({ ...saved, themeId: null, hasUnsavedChanges: true }));
  await act(async () => result.current.generateTTS());
  expect(mocks.error).toHaveBeenLastCalledWith("Save the theme first before generating TTS");
  act(() => result.current.setOpenTheme({ ...saved, hasUnsavedChanges: true }));
  await act(async () => result.current.generateTTS());
  expect(mocks.error).toHaveBeenLastCalledWith("Save your theme changes first, then generate TTS");
  expect(mocks.generate).not.toHaveBeenCalled();
});

it("ignores repeated requests while generation is pending", async () => {
  const pending = deferred<typeof generated>(); mocks.generate.mockReturnValue(pending.promise);
  const { result } = mount();
  let work!: Promise<void>;
  act(() => { work = result.current.generateTTS(); });
  expect(result.current.isGeneratingTTS).toBe(true);
  await act(async () => result.current.generateTTS());
  expect(mocks.generate).toHaveBeenCalledTimes(1);
  await act(async () => { pending.resolve(generated); await work; });
});

it.each([
  ["generation", "another theme", { ...saved, themeId: otherThemeId }],
  ["refresh", "another theme", { ...saved, themeId: otherThemeId }],
  ["generation", "a local edit", { ...saved, hasUnsavedChanges: true }],
  ["refresh", "a local edit", { ...saved, hasUnsavedChanges: true }],
])("discards a late %s after %s", async (stage, _change, next) => {
  const pending = deferred<unknown>();
  mocks[stage === "generation" ? "generate" : "query"].mockReturnValue(pending.promise);
  const { result } = mount();
  let work!: Promise<void>;
  await act(async () => { work = result.current.generateTTS(); await Promise.resolve(); });
  act(() => result.current.setOpenTheme(next));
  await act(async () => { pending.resolve(stage === "generation" ? generated : refreshed); await work; });
  expect(onRefreshed).not.toHaveBeenCalled();
  expect(mocks.success).not.toHaveBeenCalled();
  expect(result.current.isGeneratingTTS).toBe(false);
});

it("discards an old failure even after returning to the same theme", async () => {
  const pending = deferred<typeof generated>(); mocks.generate.mockReturnValue(pending.promise);
  const { result } = mount();
  let work!: Promise<void>;
  act(() => { work = result.current.generateTTS(); });
  act(() => result.current.setOpenTheme({ ...saved, themeId: null }));
  act(() => result.current.setOpenTheme(saved));
  await act(async () => { pending.reject(new Error("Old failure")); await work; });
  expect(mocks.error).not.toHaveBeenCalled();
});

it("does not refresh or show a result after the editor unmounts", async () => {
  const pending = deferred<typeof generated>(); mocks.generate.mockReturnValue(pending.promise);
  const { result, unmount } = mount();
  let work!: Promise<void>;
  act(() => { work = result.current.generateTTS(); });
  unmount();
  await act(async () => { pending.resolve(generated); await work; });
  expect(mocks.query).not.toHaveBeenCalled(); expect(mocks.success).not.toHaveBeenCalled();
});

it("plays an item, reports which one is playing and ignores empty text", () => {
  const { result } = mount();
  act(() => { result.current.playItem(2, ""); result.current.playItem(2, "gato", "clip" as Id<"_storage">); });
  expect(mocks.play).toHaveBeenCalledExactlyOnceWith("2", "gato", { storageId: "clip", themeId });
  expect(result.current.playingIndex).toBe(2);
  act(() => result.current.setOpenTheme({ ...saved, themeId: null }));
  act(() => result.current.playItem(0, "perro"));
  expect(mocks.play).toHaveBeenLastCalledWith("0", "perro", { storageId: undefined, themeId: undefined });
});
