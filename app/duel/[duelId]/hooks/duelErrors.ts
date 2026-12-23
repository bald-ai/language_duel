import { toast } from "sonner";
import { readBackendErrorCode } from "@/lib/backendErrorCodes";
import { getErrorMessage } from "@/lib/errors";

const EXPECTED_DUEL_RACE_ERROR_CODES: readonly unknown[] = [
  "STALE_ANSWER",
  "STALE_TIMEOUT",
  "DUEL_NOT_ACTIVE",
];

/** The duel moved on while a request was in flight; nothing for the player to do. */
export const isExpectedDuelRaceError = (error: unknown) =>
  EXPECTED_DUEL_RACE_ERROR_CODES.includes(readBackendErrorCode(error));

/** A `.catch` handler that logs a failed duel request and tells the player about it. */
export const reportDuelError = (fallback: string) => (error: unknown) => {
  console.error(`${fallback}:`, error);
  toast.error(getErrorMessage(error, fallback));
};
