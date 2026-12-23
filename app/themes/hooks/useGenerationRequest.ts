import { useCallback, useState } from "react";
import { getErrorMessage } from "@/lib/errors";
import type { GenerateResult } from "@/lib/themes/api";

const IDLE = { isRunning: false, error: null as string | null };

/** Runs an AI generation request and keeps its progress and failure for the dialog that started it. */
export function useGenerationRequest() {
  const [state, setState] = useState(IDLE);

  const reset = useCallback(() => setState(IDLE), []);
  const setError = useCallback((error: string) => setState({ isRunning: false, error }), []);

  /** Resolves to the generated content, or null after a failure that `error` then explains. */
  const run = useCallback(
    async <T>(request: () => Promise<GenerateResult<T>>, failureMessage: string): Promise<T | null> => {
      setState({ isRunning: true, error: null });
      try {
        const result = await request();
        if (!result.success) {
          setError(result.error || failureMessage);
          return null;
        }
        reset();
        return result.data;
      } catch (error) {
        setError(getErrorMessage(error, failureMessage));
        return null;
      }
    },
    [reset, setError],
  );

  return { ...state, run, reset, setError };
}
