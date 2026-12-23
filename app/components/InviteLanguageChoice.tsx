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

/** The language that keeps the duel from starting, or null when it can start. */
function getMissingLanguage(
  options: { isChallengerLanguageReady: boolean; inviteeLanguages: LearningLanguage[] },
  languages: PlayerLanguages,
  value: LearningLanguage
): LearningLanguage | null {
  if (!options.isChallengerLanguageReady) return languages.challenger;
  return options.inviteeLanguages.includes(value) ? null : value;
}

/**
 * Who answers in what on an incoming invite, with a picker when the viewer may
 * switch. Only languages the invite's themes are ready in can be picked. That can
 * leave out the invite's own language, when a theme got new words since. Weekly
 * goal duels keep the goal's language.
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
  const canSwitch = pickable.some((language) => language !== languages.opponent);
  const missingLanguage = options && getMissingLanguage(options, languages, value);

  return (
    <div className="mt-2 space-y-2" data-testid={`${testIdPrefix}-languages`}>
      <p className="text-xs" style={{ color: colors.text.muted }}>
        {challengerName} answers in {getLanguageName(languages.challenger)}
        {!canSwitch && `, you answer in ${getLanguageName(value)}`}
      </p>
      {canSwitch && (
        <LanguagePicker
          label="You answer in"
          value={value}
          onChange={onChange}
          disabledLanguages={LEARNING_LANGUAGES.filter((language) => !pickable.includes(language))}
          testIdPrefix={`${testIdPrefix}-language`}
        />
      )}
      {missingLanguage && (
        <p className="text-xs" style={{ color: colors.text.muted }} data-testid={`${testIdPrefix}-not-ready`}>
          Something in these themes is not in {getLanguageName(missingLanguage)} yet.{" "}
          {canSwitch ? "Pick another language or ask" : "Ask"} {challengerName} to add it.
        </p>
      )}
    </div>
  );
}
