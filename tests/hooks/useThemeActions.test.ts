import { act, renderHook } from "@testing-library/react";
import { getFunctionName } from "convex/server";
import { beforeEach, expect, it, vi } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import { useThemeActions } from "@/app/themes/hooks/useThemeActions";

const mutations = vi.hoisted(() => new Map<string, ReturnType<typeof vi.fn>>());
vi.mock("convex/react", () => ({
  useMutation: (reference: Parameters<typeof getFunctionName>[0]) => mutations.get(getFunctionName(reference)),
}));

const themeId = "theme_1" as Id<"themes">;
const words = [{ word: "cat", answer: "gato", wrongAnswers: ["perro", "pez", "ave"] }];
const newTheme = {
  name: "ANIMALS", description: "Generated theme for animals", contentType: "word" as const, wordType: "nouns" as const,
  words, visibility: "private" as const, friendsCanEdit: false, saveRequestId: "save-req-1",
};
const update = { themeId, name: "ANIMALS", words };

type Actions = ReturnType<typeof useThemeActions>;
const cases = [
  { name: "createTheme", start: (actions: Actions) => actions.create(newTheme), args: newTheme, busy: "Already creating" },
  { name: "updateTheme", start: (actions: Actions) => actions.update(update), args: update, busy: "Already saving" },
  { name: "deleteTheme", start: (actions: Actions) => actions.remove(themeId), args: { themeId }, busy: "Already deleting" },
  { name: "duplicateTheme", start: (actions: Actions) => actions.duplicate(themeId), args: { themeId }, busy: "Already duplicating" },
];

beforeEach(() => {
  for (const { name } of cases) mutations.set(`themes:${name}`, vi.fn());
});

it.each(cases)("$name runs once while a repeated tap is refused", async ({ name, start, args, busy }) => {
  let finish!: () => void;
  const mutation = mutations.get(`themes:${name}`)!;
  mutation.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
  const { result } = renderHook(useThemeActions);
  let first!: ReturnType<typeof start>;
  await act(async () => {
    first = start(result.current);
    await expect(start(result.current)).resolves.toEqual({ ok: false, error: busy });
  });
  expect(mutation).toHaveBeenCalledExactlyOnceWith(args);
  expect(result.current).toMatchObject({
    isSaving: name === "createTheme" || name === "updateTheme",
    deletingThemeId: name === "deleteTheme" ? themeId : null,
    duplicatingThemeId: name === "duplicateTheme" ? themeId : null,
  });

  await act(async () => { finish(); await expect(first).resolves.toEqual({ ok: true }); });
  expect(result.current).toMatchObject({ isSaving: false, deletingThemeId: null, duplicatingThemeId: null });
});

it.each(cases)("$name reports a failure and can be retried", async ({ name, start }) => {
  mutations.get(`themes:${name}`)!.mockRejectedValueOnce(new Error("Denied")).mockResolvedValueOnce(undefined);
  const { result } = renderHook(useThemeActions);
  await act(async () => { await expect(start(result.current)).resolves.toEqual({ ok: false, error: "Denied" }); });
  await act(async () => { await expect(start(result.current)).resolves.toEqual({ ok: true }); });
});
