"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  buildSessionItems,
  summarizeThemes,
  type SessionItem,
  type SessionThemeInput,
} from "@/lib/sessionItems";
import { sanitizeSoloReturnTo } from "@/lib/soloNavigation";
import {
  DEFAULT_LEARNING_LANGUAGE,
  getLanguageName,
  isLearningLanguage,
  type LearningLanguage,
} from "@/lib/languages";
import { countItemsWithLanguage, getThemeItems, type ThemeItems } from "@/lib/themes/languageVersions";

/**
 * Ad-hoc Solo Practice, weekly-goal practice, persisted boss sessions, and
 * spaced repetition all support mixed word + sentence decks.
 */
export type SoloSessionEntry = SessionItem;

/**
 * Gate state shared by the Solo Practice and Solo Learn pages. `ready` means all
 * five entry checks passed and `sessionItems`/`themeSummary` are usable; the
 * other three drive the {@link SoloStatusScreen}.
 */
export type SoloSourceStatus = "invalid" | "loading" | "unavailable" | "ready";

export interface SoloSessionSource {
  status: SoloSourceStatus;
  /** Message for the non-ready states; empty string when ready. */
  statusMessage: string;
  /** The language practiced, fixed for the whole session. */
  language: LearningLanguage;
  sessionItems: SoloSessionEntry[];
  themeSummary: string;
  requestedThemeIds: Id<"themes">[];
  soloPracticeSessionId: string | null;
  weeklyGoalId: string | null;
  returnTo: string;
  returnLabel: string;
  spacedRepetitionStep: number | null;
  isBossPractice: boolean;
  /**
   * Stricter "the timer/skip flow may run" readiness used by the Learn page;
   * for weekly goals it additionally requires resolved themes.
   */
  isSessionReady: boolean;
  /** Raw URL params each page parses itself (confidence in/duration in). */
  confidenceParam: string | null;
  durationParam: string | null;
}

/**
 * Resolves where a solo session's words come from — a boss/spaced-repetition
 * snapshot, a weekly goal's themes, or ad-hoc theme ids — and reports the entry
 * gate. Both solo pages share this so the ~95 lines of param reading, the three
 * Convex queries, and the five gate branches live in one place.
 */
export function useSoloSessionSource({
  loadingMessage,
}: {
  loadingMessage: string;
}): SoloSessionSource {
  const searchParams = useSearchParams();
  const themeId = searchParams.get("themeId");
  const themeIdsParam = searchParams.get("themeIds");
  const soloPracticeSessionId = searchParams.get("soloPracticeSessionId");
  const weeklyGoalId = searchParams.get("weeklyGoalId");
  const returnTo = sanitizeSoloReturnTo(searchParams.get("returnTo"));
  const returnLabel = searchParams.get("returnLabel") || "Back to Home";
  const confidenceParam = searchParams.get("confidence");
  const durationParam = searchParams.get("duration");
  const languageParam = searchParams.get("language");

  const requestedThemeIds = useMemo(() => {
    if (themeIdsParam) {
      return themeIdsParam.split(",").filter(Boolean) as Id<"themes">[];
    }
    return themeId ? [themeId as Id<"themes">] : [];
  }, [themeId, themeIdsParam]);

  const { practiceSession, weeklyGoalPractice, allThemes } = useSoloSourceQueries(
    soloPracticeSessionId, weeklyGoalId, requestedThemeIds
  );
  const requestedLanguage = isLearningLanguage(languageParam) ? languageParam : null;
  const sourceLanguage = resolveSourceLanguage(practiceSession, weeklyGoalPractice, requestedLanguage);
  // Pages only read the language once the source is ready, and it never becomes
  // ready without one.
  const language = sourceLanguage ?? DEFAULT_LEARNING_LANGUAGE;

  const selectedThemes = useMemo(() => {
    if (weeklyGoalPractice?.ok) return weeklyGoalPractice.themes;
    if (!allThemes) return [];
    const themeMap = new Map(allThemes.map((theme) => [theme._id, theme]));
    return requestedThemeIds.flatMap((requestedThemeId) => {
      const theme = themeMap.get(requestedThemeId);
      return theme ? [theme] : [];
    });
  }, [allThemes, requestedThemeIds, weeklyGoalPractice]);

  const sessionItems = useSoloSessionItems(
    practiceSession?.sessionItems, selectedThemes, language
  );
  const themeSummary = useMemo(
    () => practiceSession?.themeSummary ?? summarizeThemes(selectedThemes),
    [practiceSession?.themeSummary, selectedThemes]
  );

  const sourceState = resolveSoloSourceState({
    soloPracticeSessionId, weeklyGoalId, requestedThemeIds,
    practiceSession, weeklyGoalPractice, allThemes, requestedLanguage,
  }, selectedThemes, loadingMessage);

  return {
    ...sourceState,
    language,
    sessionItems,
    themeSummary,
    requestedThemeIds,
    soloPracticeSessionId,
    weeklyGoalId,
    returnTo,
    returnLabel,
    ...getPracticeSessionMetadata(practiceSession),
    confidenceParam,
    durationParam,
  };
}

/** A saved session keeps the items it was created with. Otherwise build them from the themes. */
function useSoloSessionItems(
  savedItems: SoloSessionEntry[] | undefined,
  themes: SessionThemeInput[],
  language: LearningLanguage,
): SoloSessionEntry[] {
  return useMemo(
    () => savedItems ?? buildSessionItems(themes, language),
    [savedItems, themes, language]
  );
}

/** Query selection follows URL precedence: saved session, weekly goal, themes. */
function useSoloSourceQueries(
  soloPracticeSessionId: string | null,
  weeklyGoalId: string | null,
  requestedThemeIds: Id<"themes">[]
) {
  const practiceSession = useQuery(
    api.weeklyGoals.getBossPracticeSession,
    soloPracticeSessionId ? { soloPracticeSessionId: soloPracticeSessionId as Id<"soloPracticeSessions"> } : "skip"
  );
  const weeklyGoalPractice = useQuery(
    api.weeklyGoals.getWeeklyGoalPracticeThemes,
    !soloPracticeSessionId && weeklyGoalId
      ? {
          weeklyGoalId: weeklyGoalId as Id<"weeklyGoals">,
          themeIds: requestedThemeIds.length > 0 ? requestedThemeIds : undefined,
        }
      : "skip"
  );
  const allThemes = useQuery(api.themes.getThemes, soloPracticeSessionId || weeklyGoalId ? "skip" : {});

  return { practiceSession, weeklyGoalPractice, allThemes };
}

type SoloSourceData = ReturnType<typeof useSoloSourceQueries>;
type SoloSourceInput = SoloSourceData & Pick<SoloSessionSource,
  "soloPracticeSessionId" | "weeklyGoalId" | "requestedThemeIds"> & {
  requestedLanguage: LearningLanguage | null;
};
type SoloSourceState = Pick<SoloSessionSource, "status" | "statusMessage" | "isSessionReady">;

function sourceState(status: SoloSourceStatus, statusMessage: string, isSessionReady = false): SoloSourceState {
  return { status, statusMessage, isSessionReady };
}

/** Saved sessions and weekly goals fix the language; ad-hoc sessions take it from the URL. */
function resolveSourceLanguage(
  practiceSession: SoloSourceData["practiceSession"],
  weeklyGoalPractice: SoloSourceData["weeklyGoalPractice"],
  requestedLanguage: LearningLanguage | null
): LearningLanguage | null {
  if (practiceSession) return practiceSession.language;
  if (weeklyGoalPractice?.ok) return weeklyGoalPractice.language;
  return requestedLanguage;
}

function resolveSoloSourceState(
  input: SoloSourceInput,
  themes: ReadonlyArray<ThemeItems & { name: string }>,
  loadingMessage: string
): SoloSourceState {
  if (input.soloPracticeSessionId) return savedSessionState(input.practiceSession, loadingMessage);
  if (input.weeklyGoalId) return weeklyGoalState(input.weeklyGoalPractice, themes.length, loadingMessage);
  if (input.requestedThemeIds.length === 0) return sourceState("invalid", "No theme selected");
  const { requestedLanguage } = input;
  if (!requestedLanguage) return sourceState("invalid", "No language selected");
  if (input.allThemes === undefined) return sourceState("loading", loadingMessage);
  if (themes.length !== input.requestedThemeIds.length) return sourceState("invalid", "Theme not found");
  const unreadyTheme = themes.find(
    (theme) => countItemsWithLanguage(theme, requestedLanguage) < getThemeItems(theme).length
  );
  if (unreadyTheme) {
    return sourceState("invalid", `"${unreadyTheme.name}" still needs ${getLanguageName(requestedLanguage)}`);
  }
  return sourceState("ready", "", true);
}

function savedSessionState(session: SoloSourceData["practiceSession"], loadingMessage: string): SoloSourceState {
  if (session === undefined) return sourceState("loading", loadingMessage);
  if (session === null) return sourceState("unavailable", "This practice session is no longer available");
  return sourceState("ready", "", true);
}

function weeklyGoalState(goal: SoloSourceData["weeklyGoalPractice"], themeCount: number, loadingMessage: string): SoloSourceState {
  if (goal === undefined) return sourceState("loading", loadingMessage);
  if (goal === null) return sourceState("unavailable", "This practice session is no longer available");
  if (!goal.ok) return sourceState("invalid", goal.message);
  return sourceState("ready", "", themeCount > 0);
}

function getPracticeSessionMetadata(session: SoloSourceData["practiceSession"]) {
  const spacedRepetitionStep = session?.sourceType === "spaced_repetition" &&
    typeof session.spacedRepetitionStep === "number" ? session.spacedRepetitionStep : null;
  return { spacedRepetitionStep, isBossPractice: session?.sourceType === "boss" };
}
