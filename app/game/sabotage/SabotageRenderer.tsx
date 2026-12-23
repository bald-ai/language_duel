"use client";

import type { SabotageEffect, SabotagePhase } from "@/lib/sabotage/types";
import { StickyNotes } from "./effects/StickyNotes";

interface SabotageRendererProps {
  effect: SabotageEffect | null;
  phase: SabotagePhase;
}

/** Full-screen sabotage layer. Every effect except sticky moves the answers instead. */
export function SabotageRenderer({ effect, phase }: SabotageRendererProps) {
  return effect === "sticky" ? <StickyNotes phase={phase} /> : null;
}
