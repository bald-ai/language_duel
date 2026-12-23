import { toast } from "sonner";

/** Longer than a usual toast: the player has to remember which text to redo. */
const WARNING_DURATION_MS = 10_000;

/** Tells the player which of their edits a save left out. See `getLostEdits`. */
export function warnAboutLostEdits(prompts: readonly string[]): void {
  if (prompts.length === 0) return;
  const names = prompts.map((prompt) => `"${prompt}"`).join(", ");
  toast.warning(
    prompts.length === 1
      ? `Your change to ${names} was not saved. Someone else renamed or deleted it meanwhile.`
      : `Your changes to ${names} were not saved. Someone else renamed or deleted them meanwhile.`,
    { duration: WARNING_DURATION_MS }
  );
}
