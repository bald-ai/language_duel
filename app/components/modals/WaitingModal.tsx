"use client";

import { ModalShell } from "./ModalShell";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { outlineButtonClassName } from "./modalButtonStyles";
import { Spinner } from "@/app/components/Spinner";

interface WaitingModalProps {
  isCancelling: boolean;
  onCancel: () => void;
}

export function WaitingModal({ isCancelling, onCancel }: WaitingModalProps) {
  const colors = useAppearanceColors();
  return (
    <ModalShell title="Waiting for opponent...">
      <p className="mb-4 text-sm text-center" style={{ color: colors.text.muted }}>
        Your duel invite has been sent. Waiting for the other player to accept.
      </p>
      <Spinner color={colors.cta.light} className="h-10 w-10 mx-auto mb-5" />
      <button
        onClick={onCancel}
        disabled={isCancelling}
        className={outlineButtonClassName}
        style={{
          backgroundColor: colors.background.elevated,
          borderColor: colors.status.danger.DEFAULT,
          color: colors.status.danger.light,
        }}
        data-testid="waiting-modal-cancel"
      >
        {isCancelling ? "Cancelling..." : "Cancel Invite"}
      </button>
    </ModalShell>
  );
}
