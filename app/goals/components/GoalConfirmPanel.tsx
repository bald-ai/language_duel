"use client";

import { useState } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";

interface GoalConfirmPanelProps {
  message: string;
  confirmLabel: string;
  busyLabel: string;
  tone: "primary" | "danger";
  dataTestIdBase: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

/** Inline "are you sure?" panel that stays busy until the confirmed action settled. */
export function GoalConfirmPanel({
  message,
  confirmLabel,
  busyLabel,
  tone,
  dataTestIdBase,
  onConfirm,
  onClose,
}: GoalConfirmPanelProps) {
  const colors = useAppearanceColors();
  const [isBusy, setIsBusy] = useState(false);
  const isDanger = tone === "danger";

  const handleConfirm = async () => {
    setIsBusy(true);
    try {
      await onConfirm();
    } finally {
      setIsBusy(false);
      onClose();
    }
  };

  return (
    <div
      className="p-4 rounded-2xl border-2 space-y-4"
      style={{
        backgroundColor: colors.background.elevated,
        borderColor: isDanger ? colors.status.danger.DEFAULT : colors.primary.dark,
      }}
    >
      <p className="text-center text-sm" style={{ color: colors.text.DEFAULT }}>
        {message}
      </p>
      <div className="flex gap-3">
        <button
          onClick={onClose}
          disabled={isBusy}
          className="flex-1 py-3 rounded-xl font-bold uppercase tracking-wider border-2 transition-colors"
          style={{
            backgroundColor: colors.background.elevated,
            borderColor: colors.primary.dark,
            color: colors.text.DEFAULT,
          }}
          data-testid={`${dataTestIdBase}-cancel`}
        >
          Cancel
        </button>
        <button
          onClick={handleConfirm}
          disabled={isBusy}
          className="flex-1 py-3 rounded-xl font-bold uppercase tracking-wider transition-colors disabled:opacity-50"
          style={{
            backgroundColor: isDanger ? colors.status.danger.DEFAULT : colors.primary.DEFAULT,
            color: "white",
            textShadow: "0 2px 4px rgba(0,0,0,0.3)",
          }}
          data-testid={`${dataTestIdBase}-confirm`}
        >
          {isBusy ? busyLabel : confirmLabel}
        </button>
      </div>
    </div>
  );
}
