"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  getLanguageName,
  LEARNING_LANGUAGES,
  type LearningLanguage,
} from "@/lib/languages";
import type { PlayerLanguages } from "@/lib/duel/decks";
import { LanguagePicker } from "./LanguagePicker";
import { cssVarColors as colors } from "./themeCssVars";

interface InviteLanguageChoiceProps {
  challengeId: Id<"challenges">;
  /** The languages on the invite: `challenger` sent it, the viewer is `opponent`. */
  languages: PlayerLanguages;
  challengerName: string;
  /** The language the viewer will answer in. */
  value: LearningLanguage;
  onChange: (language: LearningLanguage) => void;
  testIdPrefix: string;
}

/**
 * Who answers in what on an incoming invite, with a picker when the viewer may
 * switch. Only languages the invite's themes are ready in can be picked, and
 * weekly goal duels keep the goal's language.
 */
export function InviteLanguageChoice({
  challengeId,
  languages,
  challengerName,
  value,
  onChange,
  testIdPrefix,
}: InviteLanguageChoiceProps) {
  const options = useQuery(api.challenges.getInviteLanguageOptions, { challengeId });
  const pickable = options?.inviteeLanguages ?? [];

  return (
    <div className="mt-2 space-y-2" data-testid={`${testIdPrefix}-languages`}>
      <p className="text-xs" style={{ color: colors.text.muted }}>
        {challengerName} answers in {getLanguageName(languages.challenger)}
        {pickable.length <= 1 && `, you answer in ${getLanguageName(value)}`}
      </p>
      {pickable.length > 1 && (
        <LanguagePicker
          label="You answer in"
          value={value}
          onChange={onChange}
          disabledLanguages={LEARNING_LANGUAGES.filter((language) => !pickable.includes(language))}
          testIdPrefix={`${testIdPrefix}-language`}
        />
      )}
    </div>
  );
}
