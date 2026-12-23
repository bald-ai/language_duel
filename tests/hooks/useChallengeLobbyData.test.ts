import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getFunctionName } from "convex/server";
import { useChallengeData } from "@/hooks/challengeLobby/useChallengeData";
const state = vi.hoisted(() => ({ rows: {} as Record<string, unknown>, query: vi.fn() }));
vi.mock("convex/react", () => ({ useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) => { const name = getFunctionName(ref); state.query(name, args); return state.rows[name]; } }));
beforeEach(() => { state.rows = {}; vi.clearAllMocks(); });
describe("challenge lobby data", () => {
  it.each([false, true])("enables all four queries together (%s)", enabled => {
    const { result } = renderHook(() => useChallengeData(enabled));
    expect(state.query.mock.calls).toEqual([
      ["friends:getFriends", enabled ? {} : "skip"],
      ["themes:getThemes", enabled ? {} : "skip"],
      ["challenges:getPendingChallenges", enabled ? {} : "skip"],
      ["users:getCurrentUser", enabled ? {} : "skip"],
    ]);
    expect(result.current).toEqual({ users: undefined, themes: undefined, viewer: undefined, pendingChallenges: undefined });
  });
  it("retains a signed-out result and loaded empty collections", () => {
    state.rows = { "friends:getFriends": [], "themes:getThemes": [], "challenges:getPendingChallenges": [], "users:getCurrentUser": null };
    const { result } = renderHook(() => useChallengeData(true));
    expect(result.current).toEqual({ users: [], themes: [], viewer: null, pendingChallenges: [] });
  });
  it("projects display identities and counts both theme kinds", () => {
    const viewer = { _id: "user", name: "Alice", nickname: "Al", discriminator: "1234" };
    const pending = [{ challenge: { _id: "challenge" } }];
    state.rows = {
      "friends:getFriends": [{ friendId: "friend", name: "Bob", imageUrl: "https://example.test/avatar.png", nickname: "B", discriminator: "4321", isOnline: true }],
      "themes:getThemes": [{ _id: "words", name: "Animals", contentType: "word", words: [{ word: "cat" }, { word: "dog" }] }, { _id: "sentences", name: "Food", contentType: "sentence", sentenceRounds: [{ spanishSentence: "Yo como" }] }],
      "challenges:getPendingChallenges": pending,
      "users:getCurrentUser": { ...viewer, email: "private@example.test" },
    };
    const { result } = renderHook(() => useChallengeData(true));
    expect(result.current).toEqual({ viewer, pendingChallenges: pending, users: [{ _id: "friend", name: "Bob", nickname: "B", discriminator: "4321" }], themes: [{ _id: "words", name: "Animals", contentType: "word", itemCount: 2 }, { _id: "sentences", name: "Food", contentType: "sentence", itemCount: 1 }] });
  });
});
