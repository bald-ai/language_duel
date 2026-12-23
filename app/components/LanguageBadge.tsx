import { LEARNING_LANGUAGE_CONFIG, type LearningLanguage } from "@/lib/languages";
import { cssVarColors as colors } from "./themeCssVars";

/** A short language tag such as "FR". Letters, not flags: a language is not a country. */
export function LanguageBadge({ language }: { language: LearningLanguage }) {
  const { badge, name } = LEARNING_LANGUAGE_CONFIG[language];
  return (
    <span
      className="inline-block flex-shrink-0 rounded border px-1 text-[10px] font-bold leading-4 tracking-wide"
      style={{ borderColor: colors.neutral.dark, color: colors.text.muted }}
      title={name}
    >
      {badge}
    </span>
  );
}
