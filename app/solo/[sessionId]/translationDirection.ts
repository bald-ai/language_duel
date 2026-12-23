import type { SoloTranslationDirection } from "@/lib/soloPracticeRuntime";
import { stripIrr } from "@/lib/stringUtils";

/** The cue and answer of a word question, for the direction it is asked in. */
export function getDirectionalCopy(
  { word, answer }: { word: string; answer: string },
  direction: SoloTranslationDirection
) {
  return direction === "reverse"
    ? { cueText: stripIrr(answer), helperText: "Translate to English", expectedAnswer: word }
    : { cueText: word, helperText: "Translate to Spanish", expectedAnswer: answer };
}
