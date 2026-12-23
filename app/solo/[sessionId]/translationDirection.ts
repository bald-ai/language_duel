import { getLanguageName, type LearningLanguage } from "@/lib/languages";
import { stripAnswerMarker } from "@/lib/stringUtils";

export type TranslationDirection = "forward" | "reverse";

interface DirectionalWord {
  word: string;
  answer: string;
}

export function getDirectionalCopy(
  word: DirectionalWord,
  direction: TranslationDirection,
  language: LearningLanguage
) {
  if (direction === "reverse") {
    return {
      cueText: stripAnswerMarker(word.answer),
      helperText: "Translate to English",
      expectedAnswer: word.word,
      feedbackAnswer: word.word,
    };
  }

  return {
    cueText: word.word,
    helperText: `Translate to ${getLanguageName(language)}`,
    expectedAnswer: word.answer,
    feedbackAnswer: word.answer,
  };
}
