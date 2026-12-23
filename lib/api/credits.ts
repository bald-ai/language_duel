import type { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

type ConsumedCreditTransaction = {
  creditTransactionId: Id<"creditTransactions">;
};

export async function consumeCredits(
  client: ConvexHttpClient,
  creditType: "llm" | "tts",
  cost: number
): Promise<ConsumedCreditTransaction> {
  return await client.mutation(api.credits.consumeCredits, { creditType, cost });
}

/** Give credits back after a failed generation. A failed refund is logged and never hides the original failure. */
export async function refundCredits(
  client: ConvexHttpClient,
  transaction: ConsumedCreditTransaction
): Promise<void> {
  try {
    await client.mutation(api.credits.refundConsumedCredits, {
      creditTransactionId: transaction.creditTransactionId,
    });
  } catch (error) {
    console.error("Failed to refund credits:", error);
  }
}
