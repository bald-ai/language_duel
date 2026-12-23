import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { resolveLearningLanguage, type LearningLanguage } from "@/lib/languages";

/** The signed-in player's language, the starting point for every new theme. */
export function useLearningLanguage(): LearningLanguage {
  return resolveLearningLanguage(useQuery(api.users.getCurrentUser));
}
