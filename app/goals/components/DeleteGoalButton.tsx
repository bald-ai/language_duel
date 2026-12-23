"use client";

import { useState } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { GoalConfirmPanel } from "./GoalConfirmPanel";

interface DeleteGoalButtonProps {
  onDelete: () => Promise<void>;
}

export function DeleteGoalButton({ onDelete }: DeleteGoalButtonProps) {
  const colors = useAppearanceColors();
  const [showConfirm, setShowConfirm] = useState(false);

  if (showConfirm) {
    return (
      <GoalConfirmPanel
        message="This will delete the goal for both you and your partner. Continue?"
        confirmLabel="Delete"
        busyLabel="Deleting..."
        tone="danger"
        dataTestIdBase="goals-delete"
        onConfirm={onDelete}
        onClose={() => setShowConfirm(false)}
      />
    );
  }

  return (
    <button
      onClick={() => setShowConfirm(true)}
      className="w-full py-3 rounded-xl font-bold uppercase tracking-wider transition-colors border-2"
      style={{
        backgroundColor: colors.background.elevated,
        borderColor: colors.status.danger.DEFAULT,
        color: colors.status.danger.light,
      }}
      data-testid="goals-delete"
    >
      Delete Goal
    </button>
  );
}
