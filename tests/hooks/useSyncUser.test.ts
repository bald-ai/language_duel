import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSyncUser } from "@/hooks/useSyncUser";
const state = vi.hoisted(() => ({ user: null as { id: string } | null, sync: vi.fn() }));
vi.mock("@clerk/nextjs", () => ({ useUser: () => ({ user: state.user }) }));
vi.mock("convex/react", () => ({ useMutation: () => state.sync }));
beforeEach(() => { state.user = null; state.sync.mockReset().mockResolvedValue(undefined); });

describe("signed-in user synchronization", () => {
  it("waits for sign-in and skips already synchronized identities across profile changes", async () => {
    const hook = renderHook(() => useSyncUser());
    expect(state.sync).not.toHaveBeenCalled();
    state.user = { id: "clerk_a" };
    hook.rerender();
    await act(async () => {});
    expect(state.sync).toHaveBeenCalledExactlyOnceWith({ clerkId: "clerk_a" });
    state.user = { id: "clerk_a" };
    hook.rerender();
    await act(async () => {});
    expect(state.sync).toHaveBeenCalledTimes(1);
    state.user = null;
    hook.rerender();
    expect(state.sync).toHaveBeenCalledTimes(1);
  });

  it("syncs again after switching accounts", async () => {
    state.user = { id: "clerk_a" };
    const hook = renderHook(() => useSyncUser());
    state.user = { id: "clerk_b" };
    hook.rerender();
    await act(async () => {});
    expect(state.sync.mock.calls).toEqual([[{ clerkId: "clerk_a" }], [{ clerkId: "clerk_b" }]]);
  });

  it("reports a failed sync and retries it on the next profile refresh", async () => {
    const failure = new Error("offline");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    state.sync.mockRejectedValueOnce(failure);
    state.user = { id: "clerk_a" };
    const hook = renderHook(() => useSyncUser());
    await act(async () => {});
    expect(log).toHaveBeenCalledWith("Failed to sync user:", failure);
    state.user = { id: "clerk_a" };
    hook.rerender();
    await act(async () => {});
    expect(state.sync).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });
});
