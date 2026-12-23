"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { getErrorMessage } from "@/lib/errors";
import type { LearningLanguage } from "@/lib/languages";
import { LanguagePicker } from "./LanguagePicker";

/** The signed-in player's own learning language, used as the default everywhere. */
export function LearningLanguageSetting({ testIdPrefix }: { testIdPrefix: string }) {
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
    <LanguagePicker
      label="I'm learning"
      value={currentUser.learningLanguage}
      onChange={(language) => void handleChange(language)}
      disabled={isSaving}
      testIdPrefix={testIdPrefix}
    />
  );
}
