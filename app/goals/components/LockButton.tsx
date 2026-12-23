"use client";

import { useState } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { GoalConfirmPanel } from "./GoalConfirmPanel";

interface LockButtonProps {
  mode: "solo" | "shared";
  partnerLocked: boolean;
  onLock: () => Promise<void>;
}

/** The first lock is immediate; the lock that starts a shared goal asks for confirmation. */
export function LockButton({ mode, partnerLocked, onLock }: LockButtonProps) {
  const colors = useAppearanceColors();
  const [showConfirm, setShowConfirm] = useState(false);
  const [isLocking, setIsLocking] = useState(false);

  const handleLock = async () => {
    setIsLocking(true);
    try {
      await onLock();
    } finally {
      setIsLocking(false);
    }
  };

  if (showConfirm) {
    return (
      <GoalConfirmPanel
        message="Locking takes a snapshot of these themes until the end date. After this, you can't change the themes in this goal, and editing the originals won't affect it. Continue?"
        confirmLabel="Confirm"
        busyLabel="Locking..."
        tone="primary"
        dataTestIdBase="goals-lock"
        onConfirm={onLock}
        onClose={() => setShowConfirm(false)}
      />
    );
  }

  const idleLabel = mode === "solo" ? "Start Goal" : "Lock Goal";
  const label = partnerLocked ? "Lock Goal (Partner Ready ✓)" : isLocking ? "Locking..." : idleLabel;

  return (
    <button
      onClick={partnerLocked ? () => setShowConfirm(true) : handleLock}
      disabled={isLocking}
      className="w-full py-3 rounded-xl font-bold uppercase tracking-wider transition-colors disabled:opacity-50 border-2"
      style={{
        backgroundColor: colors.background.elevated,
        borderColor: colors.primary.dark,
        color: colors.text.DEFAULT,
      }}
      data-testid="goals-lock"
    >
      {label}
    </button>
  );
}
