import { useCallback } from "react";
import { useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { AI_CREDITS_EXHAUSTED_MESSAGE } from "@/lib/userFacingErrors";

/** Returns a check that refuses an AI action, with a message, when the user cannot pay for it. */
export function useLlmCreditGuard() {
  const currentUser = useQuery(api.users.getCurrentUser);

  return useCallback(
    (cost: number, signInMessage: string): boolean => {
      if (currentUser === undefined) {
        toast.error("Credits are still loading. Try again.");
        return false;
      }
      if (!currentUser) {
        toast.error(signInMessage);
        return false;
      }
      if (currentUser.llmCreditsRemaining < cost) {
        toast.error(AI_CREDITS_EXHAUSTED_MESSAGE);
        return false;
      }
      return true;
    },
    [currentUser],
  );
}
