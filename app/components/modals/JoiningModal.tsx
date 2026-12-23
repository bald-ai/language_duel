"use client";

import { ModalShell } from "./ModalShell";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { Spinner } from "@/app/components/Spinner";

export function JoiningModal() {
  const colors = useAppearanceColors();
  return (
    <ModalShell title="Joining Duel...">
      <p className="mb-4 text-sm text-center" style={{ color: colors.text.muted }}>
        Preparing the duel. Please wait.
      </p>
      <Spinner color={colors.status.success.light} className="h-12 w-12 mx-auto" />
    </ModalShell>
  );
}
