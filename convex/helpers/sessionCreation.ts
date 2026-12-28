import type { Id } from "../_generated/dataModel";
import { ConvexError, type Infer } from "convex/values";
import type { duelDeckValidator } from "../schema";
import { SEED_XOR_MASK } from "../constants";
import { requireThemesReadyForLanguages } from "./languageReadiness";
import { createShuffledItemOrder } from "./shuffle";
import { buildDuelQuestionSet, buildRelayQuestionSet } from "../../lib/answerShuffle";
import {
  buildPerLanguage,
  type PerLanguage,
  type PlayerLanguages,
} from "../../lib/duel/decks";
import type { LearningLanguage } from "../../lib/languages";
import {
  buildInitialRelayState,
  type RelayInitialState,
} from "../../lib/duel/relayEngine";
import {
  buildInitialTbtState,
  type TbtInitialState,
} from "../../lib/duel/tbtEngine";
import {
  buildSessionItems,
  getUniqueThemeIds,
  isSessionSentenceItem,
  type SessionItem,
  type SessionThemeInput,
} from "../../lib/sessionItems";
import type { BossType } from "../../lib/limitedLives";
import type { DuelDifficultyPreset } from "../../lib/difficultyUtils";
import { DUEL_MODE_LABELS, type DuelMode } from "../../lib/duelMode";
import type { HintType } from "../../lib/hintPool/types";
import type { SentenceHintType } from "../../lib/sentenceGameplay/hints";

export type DuelDeck = Infer<typeof duelDeckValidator>;

export type DuelSourceType = "normal" | "boss" | "spaced_repetition";
export type SoloPracticeSourceType = "weekly_goal" | "boss" | "spaced_repetition";

export type NormalDuelSourceFields = {
  sourceType: "normal";
  weeklyGoalId?: never;
  bossType?: never;
  spacedRepetitionStep?: never;
};

export type BossDuelSourceFields = {
  sourceType: "boss";
  weeklyGoalId: Id<"weeklyGoals">;
  bossType: BossType;
  spacedRepetitionStep?: never;
};

export type SpacedRepetitionDuelSourceFields = {
  sourceType: "spaced_repetition";
  weeklyGoalId: Id<"weeklyGoals">;
  bossType?: never;
  spacedRepetitionStep: number;
};

export type DuelSourceFields =
  | NormalDuelSourceFields
  | BossDuelSourceFields
  | SpacedRepetitionDuelSourceFields;

export type WeeklyGoalSoloSourceFields = {
  sourceType: "weekly_goal";
  weeklyGoalId: Id<"weeklyGoals">;
  bossType?: never;
  spacedRepetitionStep?: never;
};

export type BossSoloSourceFields = {
  sourceType: "boss";
  weeklyGoalId: Id<"weeklyGoals">;
  bossType: BossType;
  spacedRepetitionStep?: never;
};

export type SpacedRepetitionSoloSourceFields = {
  sourceType: "spaced_repetition";
  weeklyGoalId: Id<"weeklyGoals">;
  bossType?: never;
  spacedRepetitionStep: number;
};

export type SoloPracticeSourceFields =
  | WeeklyGoalSoloSourceFields
  | BossSoloSourceFields
  | SpacedRepetitionSoloSourceFields;

export interface ChallengeInviteFields {
  challengerId: Id<"users">;
  opponentId: Id<"users">;
  themeIds: Id<"themes">[];
  sourceType: DuelSourceType;
  weeklyGoalId?: Id<"weeklyGoals">;
  bossType?: BossType;
  spacedRepetitionStep?: number;
  status: "pending";
  languages: PlayerLanguages;
  duelDifficultyPreset: DuelDifficultyPreset;
  duelMode: DuelMode;
  ownWords?: true;
  createdAt: number;
}

export interface DuelSessionFields
  extends Partial<RelayInitialState>,
    Partial<TbtInitialState> {
  challengeId?: Id<"challenges">;
  challengerId: Id<"users">;
  opponentId: Id<"users">;
  themeIds: Id<"themes">[];
  languages: PlayerLanguages;
  decks: PerLanguage<DuelDeck>;
  playerDecks?: Record<keyof PlayerLanguages, DuelDeck>;
  sourceType: DuelSourceType;
  weeklyGoalId?: Id<"weeklyGoals">;
  bossType?: BossType;
  spacedRepetitionStep?: number;
  livesTotal?: number;
  livesRemaining?: number;
  status: "active";
  createdAt: number;
  currentItemIndex: number;
  itemOrder: number[];
  challengerAnswered: boolean;
  opponentAnswered: boolean;
  challengerScore: number;
  opponentScore: number;
  challengerPerfectRun?: boolean;
  opponentPerfectRun?: boolean;
  duelDifficultyPreset: DuelDifficultyPreset;
  duelMode: DuelMode;
  questionStartTime: number;
  hintPoolUsed: HintType[];
  sentenceHintPoolUsed: SentenceHintType[];
  currentQuestionHintFired: boolean;
  seed: number;
}

export interface SoloPracticeSessionFields {
  userId: Id<"users">;
  themeIds: Id<"themes">[];
  language: LearningLanguage;
  sessionItems: SessionItem[];
  sourceType: SoloPracticeSourceType;
  weeklyGoalId: Id<"weeklyGoals">;
  bossType?: BossType;
  spacedRepetitionStep?: number;
  status: "learning" | "practicing";
  createdAt: number;
}

function resolveDuelDifficultyPreset(preset?: DuelDifficultyPreset): DuelDifficultyPreset {
  return preset ?? "easy";
}

function validateDuelSourceFields(args: DuelSourceFields) {
  if (args.sourceType === "normal") {
    validateNormalSource(args);
    return;
  }

  if (!args.weeklyGoalId) {
    throw new ConvexError({ code: "INVALID_INPUT", message: "Weekly-goal duel sessions require weeklyGoalId" });
  }

  if (args.sourceType === "boss") {
    validateBossSource(args, "Boss duel sessions require bossType and cannot include spacedRepetitionStep");
    return;
  }

  if (args.bossType || typeof args.spacedRepetitionStep !== "number") {
    throw new ConvexError({ code: "INVALID_INPUT", message: "Spaced-repetition duel sessions require spacedRepetitionStep and cannot include bossType" });
  }
}

/**
 * Narrow a challenge's loosely-typed source columns (independent optionals on
 * the `challenges` doc) into a typed discriminated `DuelSourceFields` once, so
 * `buildDuelSession` callers don't each re-check the per-source invariants.
 */
export function challengeToDuelSourceFields(source: {
  sourceType: DuelSourceType;
  weeklyGoalId?: Id<"weeklyGoals">;
  bossType?: BossType;
  spacedRepetitionStep?: number;
}): DuelSourceFields {
  if (source.sourceType === "boss") {
    if (!source.weeklyGoalId || !source.bossType) {
      throw new ConvexError({ code: "INVALID_INPUT", message: "Boss challenge is missing source fields" });
    }
    return {
      sourceType: "boss",
      weeklyGoalId: source.weeklyGoalId,
      bossType: source.bossType,
    };
  }

  if (source.sourceType === "spaced_repetition") {
    if (!source.weeklyGoalId || typeof source.spacedRepetitionStep !== "number") {
      throw new ConvexError({ code: "INVALID_INPUT", message: "Spaced-repetition challenge is missing source fields" });
    }
    return {
      sourceType: "spaced_repetition",
      weeklyGoalId: source.weeklyGoalId,
      spacedRepetitionStep: source.spacedRepetitionStep,
    };
  }

  return { sourceType: "normal" };
}

function validateSoloPracticeSourceFields(args: SoloPracticeSourceFields) {
  if (args.sourceType === "weekly_goal") {
    if (args.bossType || args.spacedRepetitionStep !== undefined) {
      throw new ConvexError({ code: "INVALID_INPUT", message: "Weekly-goal solo practice cannot include boss or repetition fields" });
    }
    return;
  }

  if (args.sourceType === "boss") {
    validateBossSource(args, "Boss solo practice requires bossType and cannot include spacedRepetitionStep");
    return;
  }

  if (args.bossType || typeof args.spacedRepetitionStep !== "number") {
    throw new ConvexError({ code: "INVALID_INPUT", message: "Spaced-repetition solo practice requires spacedRepetitionStep and cannot include bossType" });
  }
}

export function buildChallengeInvite(args: {
  challengerId: Id<"users">;
  opponentId: Id<"users">;
  themeIds: Id<"themes">[];
  languages: PlayerLanguages;
  duelDifficultyPreset?: DuelDifficultyPreset;
  duelMode: DuelMode;
  createdAt: number;
} & DuelSourceFields): ChallengeInviteFields {
  if (args.challengerId === args.opponentId) {
    throw new ConvexError({ code: "CANNOT_SELF_TARGET", message: "Cannot challenge yourself" });
  }

  const themeIds = Array.from(new Set(args.themeIds));
  if (themeIds.length === 0) {
    throw new ConvexError({ code: "INVALID_INPUT", message: "Challenge requires at least one theme" });
  }
  validateDuelSourceFields(args);

  return {
    challengerId: args.challengerId,
    opponentId: args.opponentId,
    themeIds,
    sourceType: args.sourceType,
    weeklyGoalId: args.weeklyGoalId,
    bossType: args.bossType,
    spacedRepetitionStep: args.spacedRepetitionStep,
    status: "pending",
    languages: args.languages,
    duelDifficultyPreset: resolveDuelDifficultyPreset(args.duelDifficultyPreset),
    duelMode: args.duelMode,
    createdAt: args.createdAt,
  };
}

export function buildDuelSession(args: {
  challengeId?: Id<"challenges">;
  challengerId: Id<"users">;
  opponentId: Id<"users">;
  themes: SessionThemeInput[];
  languages: PlayerLanguages;
  livesTotal?: number;
  livesRemaining?: number;
  duelDifficultyPreset?: DuelDifficultyPreset;
  duelMode: DuelMode;
  createdAt: number;
} & DuelSourceFields): DuelSessionFields {
  // Checked before anything is built: decks are only parallel when every item
  // exists in both players' languages.
  requireThemesReadyForLanguages(args.themes, args.languages);
  const itemsByLanguage = buildPerLanguage(args.languages, (language) =>
    buildSessionItems(args.themes, language)
  );
  const sessionItems = itemsByLanguage[args.languages.challenger] ?? [];
  if (sessionItems.length === 0) {
    throw new ConvexError({ code: "INVALID_INPUT", message: "Duel requires at least one session item" });
  }
  validateDuelSourceFields(args);

  const duelDifficultyPreset = resolveDuelDifficultyPreset(args.duelDifficultyPreset);
  const itemOrder = createShuffledItemOrder(sessionItems.length);
  assertModeSupportsItems(args.duelMode, sessionItems);

  return {
    ...buildDuelModeState(args.duelMode, sessionItems.length),
    challengeId: args.challengeId,
    challengerId: args.challengerId,
    opponentId: args.opponentId,
    themeIds: getUniqueThemeIds(sessionItems),
    languages: args.languages,
    decks: buildPerLanguage(args.languages, (language) =>
      buildDuelDeck({
        duelMode: args.duelMode,
        sessionItems: itemsByLanguage[language] ?? [],
        itemOrder,
        language,
        preset: duelDifficultyPreset,
      })
    ),
    sourceType: args.sourceType,
    weeklyGoalId: args.weeklyGoalId,
    bossType: args.bossType,
    spacedRepetitionStep: args.spacedRepetitionStep,
    livesTotal: args.livesTotal,
    livesRemaining: args.livesRemaining,
    ...buildFirstRoundState(args.createdAt),
    itemOrder,
    challengerPerfectRun: args.sourceType === "normal" ? undefined : true,
    opponentPerfectRun: args.sourceType === "normal" ? undefined : true,
    duelDifficultyPreset,
    duelMode: args.duelMode,
  };
}

/** Every duel starts on its first round with nothing answered, scored or used. */
export function buildFirstRoundState(createdAt: number) {
  return {
    status: "active" as const,
    createdAt,
    currentItemIndex: 0,
    challengerAnswered: false,
    opponentAnswered: false,
    challengerScore: 0,
    opponentScore: 0,
    questionStartTime: createdAt,
    hintPoolUsed: [],
    sentenceHintPoolUsed: [],
    currentQuestionHintFired: false,
    seed: createdAt ^ SEED_XOR_MASK,
  };
}

export function buildSoloPracticeSession(args: {
  userId: Id<"users">;
  language: LearningLanguage;
  sessionItems: SessionItem[];
  startsInLearning: boolean;
  createdAt: number;
} & SoloPracticeSourceFields): SoloPracticeSessionFields {
  const sessionItems = [...args.sessionItems];
  if (sessionItems.length === 0) {
    throw new ConvexError({ code: "INVALID_INPUT", message: "Solo practice requires at least one session item" });
  }
  validateSoloPracticeSourceFields(args);

  return {
    userId: args.userId,
    themeIds: getUniqueThemeIds(sessionItems),
    language: args.language,
    sessionItems,
    sourceType: args.sourceType,
    weeklyGoalId: args.weeklyGoalId,
    bossType: args.bossType,
    spacedRepetitionStep: args.spacedRepetitionStep,
    status: args.startsInLearning ? "learning" : "practicing",
    createdAt: args.createdAt,
  };
}

function validateNormalSource(args: NormalDuelSourceFields): void {
    if (args.weeklyGoalId || args.bossType || args.spacedRepetitionStep !== undefined) {
      throw new ConvexError({ code: "INVALID_INPUT", message: "Normal duel sessions cannot include weekly-goal source fields" });
    }
}

function validateBossSource(args: BossDuelSourceFields | BossSoloSourceFields, message: string): void {
  if (!args.bossType || args.spacedRepetitionStep !== undefined) {
    throw new ConvexError({ code: "INVALID_INPUT", message });
  }
}

function assertModeSupportsItems(duelMode: DuelMode, sessionItems: SessionItem[]) {
  if (duelMode === "tbt" && sessionItems.some((item) => !isSessionSentenceItem(item))) {
    throw new ConvexError({ code: "TBT_REQUIRES_SENTENCES", message: `${DUEL_MODE_LABELS.tbt} duels require an all-sentence deck` });
  }
}

/** Build only the state owned by the chosen game mode. */
function buildDuelModeState(duelMode: DuelMode, itemCount: number) {
  if (duelMode === "relay") return buildInitialRelayState(itemCount);
  if (duelMode === "tbt") return buildInitialTbtState();
  return {};
}

/** One language's items and questions. Every deck follows the same `itemOrder`. */
export function buildDuelDeck(args: {
  duelMode: DuelMode;
  sessionItems: SessionItem[];
  itemOrder: number[];
  language: LearningLanguage;
  preset: DuelDifficultyPreset;
}): DuelDeck {
  const { duelMode, sessionItems, itemOrder, language, preset } = args;
  if (duelMode === "relay") {
    return {
      sessionItems,
      duelQuestions: buildRelayQuestionSet(sessionItems, itemOrder, language, "medium"),
      relayHardQuestions: buildRelayQuestionSet(sessionItems, itemOrder, language, "hard"),
    };
  }
  return {
    sessionItems,
    duelQuestions: buildDuelQuestionSet(sessionItems, itemOrder, language, preset),
  };
}
