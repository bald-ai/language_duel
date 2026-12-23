import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useGenerationRequest } from "@/app/themes/hooks/useGenerationRequest";
import type { GenerateResult } from "@/lib/themes/api";

const FAILURE = "Failed to generate words";

describe("useGenerationRequest", () => {
  it("is running until the content arrives", async () => {
    let finish!: (result: GenerateResult<string>) => void;
    const { result } = renderHook(useGenerationRequest);
    let pending!: Promise<string | null>;
    act(() => {
      pending = result.current.run(
        () => new Promise<GenerateResult<string>>((resolve) => { finish = resolve; }),
        FAILURE,
      );
    });
    expect(result.current).toMatchObject({ isRunning: true, error: null });

    await act(async () => {
      finish({ success: true, data: "perro" });
      await expect(pending).resolves.toBe("perro");
    });
    expect(result.current).toMatchObject({ isRunning: false, error: null });
  });

  it.each([
    ["a refused request", async () => ({ success: false as const, error: "No credits" }), "No credits"],
    ["a refusal without a reason", async () => ({ success: false as const, error: "" }), FAILURE],
    ["a thrown error", async () => { throw new Error("Offline"); }, "Offline"],
    ["a thrown non-error", async () => { throw "Offline"; }, `${FAILURE}. Please try again.`],
  ])("explains %s and clears the explanation on retry", async (_case, request, message) => {
    const { result } = renderHook(useGenerationRequest);
    await act(async () => {
      await expect(result.current.run<string>(request, FAILURE)).resolves.toBeNull();
    });
    expect(result.current).toMatchObject({ isRunning: false, error: message });

    await act(async () => {
      await result.current.run(async () => ({ success: true, data: "perro" }), FAILURE);
    });
    expect(result.current).toMatchObject({ isRunning: false, error: null });
  });

  it("shows a problem found before sending and clears it on reset", () => {
    const { result } = renderHook(useGenerationRequest);
    act(() => result.current.setError("Choose a unique word"));
    expect(result.current.error).toBe("Choose a unique word");
    act(() => result.current.reset());
    expect(result.current).toMatchObject({ isRunning: false, error: null });
  });
});
