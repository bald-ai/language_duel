import type { Doc } from "../_generated/dataModel";
import { summarizeSessionItems, toSessionThemeInput } from "../helpers/sessionItems";
import { listWeeklyGoalThemeSnapshots } from "../helpers/weeklyGoalSnapshots";
import { buildSessionItems } from "../../lib/sessionItems";
import type { CtxWithDb, LoadedSnapshotContent } from "./types";

export function buildDeferredSnapshotContent(goal: Doc<"weeklyGoals">): LoadedSnapshotContent {
  return {
    ok: true,
    sessionItems: [],
    themeCount: goal.themes.length,
    itemCount: 0,
    themeSummary: "",
  };
}

type Snapshot = Doc<"weeklyGoalThemeSnapshots">;

function validateSnapshotForSpacedRepetition(
  themeName: string,
  snapshot: Snapshot
): { ok: true } | { ok: false; message: string } {
  if (snapshot.contentType === "word") {
    if (snapshot.words.length === 0) {
      return {
        ok: false,
        message: `"${themeName}" snapshot has no words. Spaced repetition cannot start.`,
      };
    }
    return { ok: true };
  }

  if (snapshot.sentenceRounds.length === 0) {
    return {
      ok: false,
      message: `"${themeName}" snapshot has no sentence rounds. Spaced repetition cannot start.`,
    };
  }
  return { ok: true };
}

/** The goal's snapshots in theme order, or the reason repetition cannot start. */
async function loadValidatedSnapshots(
  ctx: CtxWithDb,
  goal: Doc<"weeklyGoals">
): Promise<{ ok: true; snapshots: Snapshot[] } | { ok: false; message: string }> {
  const snapshotsByOriginalThemeId = new Map(
    (await listWeeklyGoalThemeSnapshots(ctx, goal._id)).map((snapshot) => [
      String(snapshot.originalThemeId),
      snapshot,
    ])
  );
  const snapshots: Snapshot[] = [];

  for (const theme of goal.themes) {
    const snapshot = snapshotsByOriginalThemeId.get(String(theme.themeId));
    if (!snapshot) {
      return {
        ok: false,
        message: `"${theme.themeName}" snapshot is missing. Spaced repetition cannot use live theme data.`,
      };
    }
    const validation = validateSnapshotForSpacedRepetition(theme.themeName, snapshot);
    if (!validation.ok) return validation;
    snapshots.push(snapshot);
  }

  if (snapshots.length === 0) {
    return {
      ok: false,
      message: "This goal snapshot has no items. Spaced repetition cannot start.",
    };
  }

  return { ok: true, snapshots };
}

/** Availability probe for the board, which does not need the session items. */
export async function assertSnapshotContentReady(
  ctx: CtxWithDb,
  goal: Doc<"weeklyGoals">
): Promise<{ ok: true } | { ok: false; message: string }> {
  const loaded = await loadValidatedSnapshots(ctx, goal);
  return loaded.ok ? { ok: true } : loaded;
}

export async function loadSpacedRepetitionSnapshotContent(
  ctx: CtxWithDb,
  goal: Doc<"weeklyGoals">
): Promise<LoadedSnapshotContent> {
  const loaded = await loadValidatedSnapshots(ctx, goal);
  if (!loaded.ok) return loaded;

  const sessionItems = buildSessionItems(
    loaded.snapshots.map((snapshot) => toSessionThemeInput(snapshot.originalThemeId, snapshot))
  );

  return {
    ok: true,
    sessionItems,
    themeCount: loaded.snapshots.length,
    itemCount: sessionItems.length,
    themeSummary: summarizeSessionItems(sessionItems),
  };
}
