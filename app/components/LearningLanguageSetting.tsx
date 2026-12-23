"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { getErrorMessage } from "@/lib/errors";
import type { LearningLanguage } from "@/lib/languages";
import { LanguagePicker } from "./LanguagePicker";
import { cssVarColors as colors } from "./themeCssVars";

/** The signed-in player's own learning language, used as the default everywhere. */
export function LearningLanguageSetting({
  testIdPrefix,
  note,
}: {
  testIdPrefix: string;
  note?: string;
}) {
  const currentUser = useQuery(api.users.getCurrentUser);
  const updateLearningLanguage = useMutation(api.userPreferences.updateLearningLanguage);
  const [isSaving, setIsSaving] = useState(false);

  if (!currentUser) return null;

  const handleChange = async (learningLanguage: LearningLanguage) => {
    setIsSaving(true);
    try {
      await updateLearningLanguage({ learningLanguage });
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to change your learning language"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section
      className="rounded-2xl border-2 px-4 py-3"
      style={{ backgroundColor: colors.background.elevated, borderColor: colors.primary.dark }}
    >
      <LanguagePicker
        label="I'm learning"
        value={currentUser.learningLanguage}
        onChange={(language) => void handleChange(language)}
        disabled={isSaving}
        testIdPrefix={testIdPrefix}
      />
      {note && (
        <p className="mt-3 text-xs" style={{ color: colors.text.muted }}>
          {note}
        </p>
      )}
    </section>
  );
}
