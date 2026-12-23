"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Id } from "@/convex/_generated/dataModel";
import type { GoalWithUsers } from "@/convex/weeklyGoals";

const LAST_GOAL_KEY = "language_duel_last_weekly_goal";

/** Which goal the page shows: the one picked here, else the last one viewed, else the first. */
export function useGoalSelection(allGoals: GoalWithUsers[] | undefined) {
  const [selectionOverride, setSelectionOverride] = useState<Id<"weeklyGoals"> | null | undefined>(undefined);
  const [showCreationFlow, setShowCreationFlow] = useState(false);

  const defaultSelectedGoalId = useMemo(() => {
    if (!allGoals || allGoals.length === 0) return null;

    const lastGoalId = localStorage.getItem(LAST_GOAL_KEY);
    const lastGoal = allGoals.find(({ goal }) => goal._id === lastGoalId);
    return (lastGoal ?? allGoals[0]).goal._id;
  }, [allGoals]);

  const selectedGoalId =
    selectionOverride === undefined ? defaultSelectedGoalId : selectionOverride;

  useEffect(() => {
    if (selectedGoalId) {
      localStorage.setItem(LAST_GOAL_KEY, selectedGoalId);
    }
  }, [selectedGoalId]);

  const selectGoal = useCallback((goalId: Id<"weeklyGoals">) => {
    setSelectionOverride(goalId);
    setShowCreationFlow(false);
  }, []);

  return {
    selectedGoalId,
    showCreationFlow,
    selectGoal,
    clearSelectedGoal: () => setSelectionOverride(null),
    showCreateGoal: () => setShowCreationFlow(true),
    hideCreateGoal: () => setShowCreationFlow(false),
  };
}
