import type { SabotageEffect, SabotagePhase } from "@/lib/sabotage/types";
import {
  SABOTAGE_DURATION_MS,
  SABOTAGE_WIND_DOWN_MS,
  SABOTAGE_WIND_UP_MS,
} from "@/lib/sabotage/constants";

/** Sticky notes fade by themselves; every other effect lasts until the question ends. */
export function isPersistentSabotageEffect(effect: SabotageEffect): boolean {
  return effect !== "sticky";
}

/** When each phase starts after the effect hits. A null phase ends the effect. */
export function getSabotagePhaseSchedule(effect: SabotageEffect): Array<{
  delayMs: number;
  phase: SabotagePhase | null;
}> {
  if (isPersistentSabotageEffect(effect)) {
    return [{ delayMs: 0, phase: "full" }];
  }

  return [
    { delayMs: SABOTAGE_WIND_UP_MS, phase: "full" },
    { delayMs: SABOTAGE_WIND_DOWN_MS, phase: "wind-down" },
    { delayMs: SABOTAGE_DURATION_MS, phase: null },
  ];
}
