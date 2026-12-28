import { defineSchema, defineTable } from "convex/server";
import { v, type Infer, type Validator, type VString } from "convex/values";
import { TTS_PROVIDER_IDS } from "../lib/tts/providers";
import { DUEL_MODES } from "../lib/duelMode";
import { LEARNING_LANGUAGES, type LearningLanguage } from "../lib/languages";
import { HINT_TYPES } from "../lib/hintPool/types";
import { SENTENCE_HINT_TYPES } from "../lib/sentenceGameplay/hints";
import { SABOTAGE_EFFECTS } from "../lib/sabotage/types";
import type { WordType } from "../lib/themes/wordTypes";
import { THEME_CONTENT_TYPES } from "../lib/themes/sentenceTypes";
import type { ThemeContentType } from "../lib/themes/sentenceTypes";
import type { NotificationEmailTrigger } from "../lib/notifications/definitions";

// ===========================================
// Shared Validators
// ===========================================

export const learningLanguageValidator = v.union(
  v.literal(LEARNING_LANGUAGES[0]),
  v.literal(LEARNING_LANGUAGES[1]),
  v.literal(LEARNING_LANGUAGES[2])
);

/** One optional entry per learning language, e.g. `{ es: …, fr: … }`. */
function perLanguage<TValidator extends Validator<unknown, "required", string>>(
  validator: TValidator
) {
  return v.object({
    es: v.optional(validator),
    fr: v.optional(validator),
    de: v.optional(validator),
  });
}

// Drift guard: `perLanguage` must list exactly the learning languages.
type PerLanguageKeys = keyof Infer<ReturnType<typeof perLanguage<VString>>>;
const _perLanguageMatchesLearningLanguages: [PerLanguageKeys] extends [LearningLanguage]
  ? [LearningLanguage] extends [PerLanguageKeys]
    ? true
    : never
  : never = true;
void _perLanguageMatchesLearningLanguages;

// A theme item is one English concept. `versions` holds how each language says
// it; both players of a duel get the same item in their own language. See
// lib/themes/languageVersions.ts.
const themeWordValidator = v.object({
  word: v.string(),
  versions: perLanguage(
    v.object({
      answer: v.string(),
      wrongAnswers: v.array(v.string()),
      ttsStorageId: v.optional(v.id("_storage")),
    })
  ),
});

// Sentence themes store the editable source: an English prompt and, per
// language, the canonical sentence plus 3 single-word distractors (decisions:
// round shape). Gameplay tokenizes the target sentence on whitespace at play
// time. `ttsStorageId` holds the pre-generated audio of that sentence. It is
// copied onto sentence session items and masked from active duel DTOs until the
// answer is revealed.
const themeSentenceRoundValidator = v.object({
  englishPrompt: v.string(),
  versions: perLanguage(
    v.object({
      targetSentence: v.string(),
      wordMeanings: v.array(v.string()),
      freeWordPositions: v.array(v.number()),
      distractors: v.array(v.string()),
      ttsStorageId: v.optional(v.id("_storage")),
    })
  ),
});

export const themeContentTypeValidator = v.union(
  v.literal(THEME_CONTENT_TYPES[0]),
  v.literal(THEME_CONTENT_TYPES[1])
);

// Drift guard: the contentType validator must match the canonical
// ThemeContentType (lib/themes/sentenceTypes.ts). If they diverge, this
// assignment fails typecheck.
type AssertContentTypeMatches = [Infer<typeof themeContentTypeValidator>] extends [ThemeContentType]
  ? [ThemeContentType] extends [Infer<typeof themeContentTypeValidator>]
    ? true
    : never
  : never;
const _contentTypeValidatorMatches: AssertContentTypeMatches = true;
void _contentTypeValidatorMatches;

export const wordTypeValidator = v.union(
  v.literal("nouns"),
  v.literal("verbs"),
  v.literal("adjectives"),
  v.literal("adverbs")
);

// Drift guard: wordTypeValidator must stay in sync with the canonical WordType
// (lib/themes/wordTypes.ts). If they diverge, this assignment fails typecheck.
type AssertExact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
const _wordTypeValidatorMatchesWordType: AssertExact<
  Infer<typeof wordTypeValidator>,
  WordType
> = true;
void _wordTypeValidatorMatchesWordType;

export const ttsProviderValidator = v.union(
  v.literal(TTS_PROVIDER_IDS.RESEMBLE),
  v.literal(TTS_PROVIDER_IDS.ELEVENLABS)
);

export const optionalWordTypeValidator = v.optional(wordTypeValidator);

// Each session item carries a `kind` discriminator so mixed word+sentence
// decks can flow through the same `sessionItems` array. An item is flat: it holds
// one language's version. The word variant
// preserves the historical word fields (so existing consumers can narrow once
// and keep the same property access). The sentence variant carries the
// editable sentence source verbatim — the gameplay tile pool is derived at
// play time from `targetSentence`; `ttsStorageId` is optional stored audio for
// reveal/listen surfaces.
const sessionWordItemValidator = v.object({
  kind: v.literal("word"),
  word: v.string(),
  answer: v.string(),
  wrongAnswers: v.array(v.string()),
  ttsStorageId: v.optional(v.id("_storage")),
  themeId: v.id("themes"),
  themeName: v.string(),
});

const sessionSentenceItemValidator = v.object({
  kind: v.literal("sentence"),
  englishPrompt: v.string(),
  targetSentence: v.string(),
  wordMeanings: v.array(v.string()),
  freeWordPositions: v.array(v.number()),
  distractors: v.array(v.string()),
  ttsStorageId: v.optional(v.id("_storage")),
  themeId: v.id("themes"),
  themeName: v.string(),
});

const sessionItemValidator = v.union(
  sessionWordItemValidator,
  sessionSentenceItemValidator
);

// The language each player answers in, frozen when the duel starts.
export const playerLanguagesValidator = v.object({
  challenger: learningLanguageValidator,
  opponent: learningLanguageValidator,
});

const playerRoleValidator = v.union(v.literal("challenger"), v.literal("opponent"));
const difficultyLevelValidator = v.union(
  v.literal("easy"),
  v.literal("medium"),
  v.literal("hard")
);

const challengeStatusValidator = v.union(
  v.literal("pending"),
  v.literal("accepted"),
  v.literal("declined"),
  v.literal("cancelled")
);

const duelStatusValidator = v.union(
  v.literal("active"),
  v.literal("completed"),
  v.literal("stopped")
);

const soloPracticeStatusValidator = v.union(
  v.literal("learning"),
  v.literal("practicing"),
  v.literal("completed")
);

const duelSourceTypeValidator = v.union(
  v.literal("normal"),
  v.literal("boss"),
  v.literal("spaced_repetition")
);

const soloPracticeSourceTypeValidator = v.union(
  v.literal("weekly_goal"),
  v.literal("boss"),
  v.literal("spaced_repetition")
);

const bossTypeValidator = v.union(v.literal("mini"), v.literal("big"));

// A duel's chosen difficulty preset uses the same three levels as a question's
// difficulty — one validator, not two near-identical copies.
export const duelDifficultyPresetValidator = difficultyLevelValidator;

export const duelModeValidator = v.union(
  v.literal(DUEL_MODES[0]),
  v.literal(DUEL_MODES[1]),
  v.literal(DUEL_MODES[2]),
  v.literal(DUEL_MODES[3])
);

const relayPhaseValidator = v.union(
  v.literal("pick"),
  v.literal("answer"),
  v.literal("feedback")
);

const relayLastResultValidator = v.object({
  position: v.number(),
  chosen: v.string(),
  correct: v.boolean(),
  scorer: v.union(playerRoleValidator, v.null()),
});

const relayHardBudgetValidator = v.object({
  challenger: v.number(),
  opponent: v.number(),
});

// Per-player sentence-round progress. The server is the only authority for
// `placedTileIndices` / `mistakes` / `completed`: each tap is its own mutation
// (`tapSentenceTile`), and `answerSentenceRound` reads this state — it doesn't
// trust client-reported completion or mistakes. One row per (questionIndex,
// role); rows are appended lazily on first tap.
const sentenceProgressEntryValidator = v.object({
  questionIndex: v.number(),
  role: playerRoleValidator,
  placedTileIndices: v.array(v.number()),
  mistakes: v.number(),
  completed: v.boolean(),
  finalized: v.boolean(),
  // PvP build-and-confirm only: count of failed Confirm attempts this round.
  // Drives the competitive scoring ladder (0 fails → +1, 1 → 0, ≥2 → −1).
  // Absent on per-tap (PvE/Solo) rows; coalesced to 0 in the rules.
  failedConfirms: v.optional(v.number()),
  // PvP build-and-confirm only: the board snapshot recorded on the last failed
  // Confirm. Re-confirming the identical board (e.g. a double-click) is a no-op
  // so penalties can't stack without the player actually changing the sentence.
  lastFailedConfirmTileIndices: v.optional(v.array(v.number())),
});

export const hintTypeValidator = v.union(
  v.literal(HINT_TYPES[0]),
  v.literal(HINT_TYPES[1]),
  v.literal(HINT_TYPES[2]),
  v.literal(HINT_TYPES[3])
);

// PvE sentence hint pool (build-and-confirm rounds). Mirrors hintTypeValidator
// but the three literals come from the sentence pool (lib/sentenceGameplay/hints).
export const sentenceHintTypeValidator = v.union(
  v.literal(SENTENCE_HINT_TYPES[0]),
  v.literal(SENTENCE_HINT_TYPES[1]),
  v.literal(SENTENCE_HINT_TYPES[2])
);

// One revealed slot from the reveal_tiles hint: the slot index and every pool
// tile whose text fills it (repeated words make several tiles valid for a slot).
const sentenceTileRevealValidator = v.object({
  position: v.number(),
  tileIndices: v.array(v.number()),
});

const hintRevealValidator = v.union(
  v.object({
    kind: v.literal("anagram"),
    value: v.string(),
  }),
  v.object({
    kind: v.literal("letterCount"),
    value: v.array(v.number()),
  })
);

// duelQuestions is parallel to itemOrder: one snapshot per position in the
// deck. Word positions store the shuffled multiple-choice snapshot;
// sentence positions store the pre-shuffled tile pool plus the canonical
// solution (server-only — masked at the DTO boundary in convex/duels.ts).
const duelWordQuestionValidator = v.object({
  kind: v.literal("word"),
  options: v.array(v.string()),
  correctOption: v.string(),
  difficulty: difficultyLevelValidator,
  points: v.number(),
});

const duelSentenceQuestionValidator = v.object({
  kind: v.literal("sentence"),
  englishPrompt: v.string(),
  targetSentence: v.string(),
  tilePool: v.array(v.string()),
  tileMeanings: v.array(v.union(v.string(), v.null())),
});

const duelQuestionValidator = v.union(
  duelWordQuestionValidator,
  duelSentenceQuestionValidator
);

// Everything that differs between the players of a mixed-language duel. There is
// one deck per language in play; players learning the same language share it.
// All decks are parallel: the same index is the same English item.
export const duelDeckValidator = v.object({
  sessionItems: v.array(sessionItemValidator),
  duelQuestions: v.array(duelQuestionValidator),
  // Relay only. Parallel to duelQuestions: the hard-upgrade variant per
  // position. Server-only — never shipped to clients.
  relayHardQuestions: v.optional(v.array(duelQuestionValidator)),
});

// What one player did in a finished round of an own-words duel. `pickedOption` is
// left out when the round timed out and on sentence rounds, which have no option.
const playedRoundSideValidator = v.object({
  isCorrect: v.boolean(),
  pickedOption: v.optional(v.string()),
});

// What the hints on the current question did to one language's options or tiles.
const duelHintEffectsValidator = v.object({
  eliminatedOptions: v.optional(v.array(v.string())),
  reveal: v.optional(hintRevealValidator),
  // remove_distractor: pool tile indices greyed out + skipped for this round.
  eliminatedTileIndices: v.optional(v.array(v.number())),
  // reveal_tiles: the marked slots for this round.
  revealedTiles: v.optional(v.array(sentenceTileRevealValidator)),
});

export const sabotageEffectValidator = v.union(
  v.literal(SABOTAGE_EFFECTS[0]),
  v.literal(SABOTAGE_EFFECTS[1]),
  v.literal(SABOTAGE_EFFECTS[2]),
  v.literal(SABOTAGE_EFFECTS[3])
);

const sabotageValidator = v.object({
  effect: sabotageEffectValidator,
  timestamp: v.number(),
});

// Fields shared by every session-source table (challenges, duels,
// soloPracticeSessions): the themes played plus the optional weekly-goal / boss /
// spaced-repetition linkage. Each table adds its own `sourceType` union, and
// soloPracticeSessions overrides `weeklyGoalId` to required.
const sessionSourceFields = {
  themeIds: v.array(v.id("themes")),
  weeklyGoalId: v.optional(v.id("weeklyGoals")),
  bossType: v.optional(bossTypeValidator),
  spacedRepetitionStep: v.optional(v.number()),
};

// ===========================================
// Schema Definition
// ===========================================

// Notification type validator
export const notificationTypeValidator = v.union(
  v.literal("friend_request"),
  v.literal("weekly_goal_invitation"),
  v.literal("weekly_goal_draft_expiring"),
  v.literal("challenge_invite")
);

const notificationStatusValidator = v.union(
  v.literal("pending"),
  v.literal("read"),
  v.literal("dismissed")
);

const weeklyGoalLifecycleStatusValidator = v.union(
  v.literal("draft"),
  v.literal("locked"),
  v.literal("grace_period"),
  v.literal("completed")
);

const weeklyGoalBossStatusValidator = v.union(
  v.literal("unavailable"),
  v.literal("ready"),
  v.literal("defeated")
);

const weeklyGoalModeValidator = v.union(
  v.literal("solo"),
  v.literal("shared")
);

const friendRequestPayloadValidator = v.object({
  friendRequestId: v.id("friendRequests"),
});
const weeklyGoalPayloadValidator = v.object({
  goalId: v.id("weeklyGoals"),
  themeCount: v.number(),
  event: v.union(
    v.literal("invite"),
    v.literal("declined"),
    v.literal("partner_locked"),
    v.literal("goal_unlocked"),
    v.literal("goal_activated"),
    v.literal("goal_completed"),
    v.literal("goal_completed_solo")
  ),
});
const draftExpiringPayloadValidator = v.object({
  goalId: v.id("weeklyGoals"),
  themeCount: v.number(),
});
const challengeInvitePayloadValidator = v.object({
  challengeId: v.id("challenges"),
  themeName: v.string(),
  duelDifficultyPreset: duelDifficultyPresetValidator,
  duelMode: duelModeValidator,
  languages: playerLanguagesValidator,
  ownWords: v.optional(v.literal(true)),
});
export const notificationPayloadValidator = v.union(
  friendRequestPayloadValidator,
  weeklyGoalPayloadValidator,
  draftExpiringPayloadValidator,
  challengeInvitePayloadValidator
);

const notificationFields = {
  fromUserId: v.id("users"),
  toUserId: v.id("users"),
  status: notificationStatusValidator,
  createdAt: v.number(),
};

export type NotificationPayload = Infer<typeof notificationPayloadValidator>;

// Email notification trigger types
export const emailNotificationTriggerValidator = v.union(
  v.literal("immediate_challenge_invite"),
  v.literal("weekly_goal_invite"),
  v.literal("weekly_goal_locked"),
  v.literal("weekly_goal_accepted"),
  v.literal("weekly_goal_daily_reminder"),
  v.literal("weekly_goal_draft_expiring"),
  v.literal("weekly_goal_grace_period_reminder"),
  v.literal("weekly_goal_reminder_1"),
  v.literal("weekly_goal_reminder_2")
);

// Drift guard: the trigger validator must match the canonical trigger contract
// (NOTIFICATION_EMAIL_TRIGGER_DEFINITIONS in lib/notifications/definitions.ts).
// If they diverge, this assignment fails typecheck.
const _emailTriggerValidatorMatchesContract: AssertExact<
  Infer<typeof emailNotificationTriggerValidator>,
  NotificationEmailTrigger
> = true;
void _emailTriggerValidatorMatchesContract;

export default defineSchema({
  // -------------------------------------------
  // Users Table
  // -------------------------------------------
  users: defineTable({
    clerkId: v.string(),
    email: v.string(),
    name: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    nickname: v.string(),
    discriminator: v.optional(v.number()),
    llmCreditsRemaining: v.number(),
    ttsGenerationsRemaining: v.number(),
    // TTS provider preference. Default lives in lib/tts/providers.
    ttsProvider: v.optional(ttsProviderValidator),
    creditsMonth: v.string(),
    // The language this player answers in. Unset until they pick one; the
    // default lives in lib/languages.
    learningLanguage: v.optional(learningLanguageValidator),
    // User preferences for theme system
    selectedColorSet: v.optional(v.string()),
    selectedBackground: v.optional(v.string()),
    showExperimentalFeatures: v.optional(v.boolean()),
    // Archived themes (hidden from main list)
    archivedThemeIds: v.optional(v.array(v.id("themes"))),
    // Guard against concurrent theme-level TTS generation runs
    ttsGenerationLockToken: v.optional(v.string()),
    ttsGenerationLockExpiresAt: v.optional(v.number()),
    // Presence tracking
    lastSeenAt: v.optional(v.number()),
  })
    .index("by_clerk_id", ["clerkId"])
    .index("by_nickname_discriminator", ["nickname", "discriminator"]),

  // One-use ledger rows for provider-backed credit charges. A provider flow can
  // refund a consumed row if it fails before useful content/audio is delivered.
  creditTransactions: defineTable({
    userId: v.id("users"),
    creditType: v.union(v.literal("llm"), v.literal("tts")),
    cost: v.number(),
    creditsMonth: v.string(),
    status: v.union(v.literal("consumed"), v.literal("refunded")),
    createdAt: v.number(),
    refundedAt: v.optional(v.number()),
  }),

  // -------------------------------------------
  // Themes Table
  //
  // Two content types share this table: word themes carry `words`, sentence
  // themes carry `sentenceRounds`. `contentType` is the discriminator and the
  // table is a discriminated union: word themes require `words` and reject
  // `sentenceRounds`, sentence themes require `sentenceRounds` and reject
  // `words`. `wordType` only applies to word themes.
  // -------------------------------------------
  themes: defineTable(
    v.union(
      v.object({
        name: v.string(),
        description: v.string(),
        contentType: v.literal("word"),
        wordType: wordTypeValidator,
        words: v.array(themeWordValidator),
        createdAt: v.number(),
        ownerId: v.id("users"),
        visibility: v.union(v.literal("private"), v.literal("shared")),
        friendsCanEdit: v.optional(v.boolean()),
        saveRequestId: v.optional(v.string()),
      }),
      v.object({
        name: v.string(),
        description: v.string(),
        contentType: v.literal("sentence"),
        sentenceRounds: v.array(themeSentenceRoundValidator),
        createdAt: v.number(),
        ownerId: v.id("users"),
        visibility: v.union(v.literal("private"), v.literal("shared")),
        friendsCanEdit: v.optional(v.boolean()),
        saveRequestId: v.optional(v.string()),
      })
    )
  )
    .index("by_owner", ["ownerId"])
    .index("by_visibility_owner", ["visibility", "ownerId"])
    .index("by_owner_save_request", ["ownerId", "saveRequestId"]),

  // -------------------------------------------
  // Friend Requests Table
  // -------------------------------------------
  friendRequests: defineTable({
    senderId: v.id("users"),
    receiverId: v.id("users"),
    status: v.union(v.literal("pending"), v.literal("accepted"), v.literal("rejected")),
    createdAt: v.number(),
  })
    .index("by_receiver", ["receiverId", "status"])
    .index("by_sender_status", ["senderId", "status"])
    .index("by_sender", ["senderId"])
    .index("by_status_createdAt", ["status", "createdAt"]),

  // -------------------------------------------
  // Friends Table (bidirectional)
  // -------------------------------------------
  friends: defineTable({
    userId: v.id("users"),
    friendId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_friend", ["friendId"]),

  // -------------------------------------------
  // Challenges Table
  // -------------------------------------------
  challenges: defineTable({
    challengerId: v.id("users"),
    opponentId: v.id("users"),
    ...sessionSourceFields,
    // The opponent's is a suggestion until they accept with their own choice.
    languages: playerLanguagesValidator,
    sourceType: duelSourceTypeValidator,
    status: challengeStatusValidator,
    duelDifficultyPreset: duelDifficultyPresetValidator,
    duelMode: duelModeValidator,
    // Own-words challenge: each player brings their own themes. `themeIds` are the
    // challenger's, and `opponentThemeIds` is set when the friend accepts.
    ownWords: v.optional(v.literal(true)),
    opponentThemeIds: v.optional(v.array(v.id("themes"))),
    duelId: v.optional(v.id("duels")),
    createdAt: v.number(),
    acceptedAt: v.optional(v.number()),
    resolvedAt: v.optional(v.number()),
  })
    .index("by_challenger", ["challengerId"])
    .index("by_opponent", ["opponentId"])
    .index("by_opponent_status", ["opponentId", "status"])
    .index("by_status", ["status"])
    .index("by_weeklyGoalId", ["weeklyGoalId"]),

  // -------------------------------------------
  // Duels Table
  // -------------------------------------------
  duels: defineTable({
    challengeId: v.optional(v.id("challenges")),
    challengerId: v.id("users"),
    opponentId: v.id("users"),
    ...sessionSourceFields,
    languages: playerLanguagesValidator,
    decks: perLanguage(duelDeckValidator),
    // Own-words duels only, with `decks` left empty. Each player has their own
    // items, so position N is a different English item for each of them. It is the
    // same kind of round (word or sentence) with the same difficulty and points.
    playerDecks: v.optional(
      v.object({ challenger: duelDeckValidator, opponent: duelDeckValidator })
    ),
    // Own-words duels only: one entry per finished round, in played order.
    playedRounds: v.optional(
      v.array(
        v.object({ challenger: playedRoundSideValidator, opponent: playedRoundSideValidator })
      )
    ),
    sourceType: duelSourceTypeValidator,
    livesTotal: v.optional(v.number()),
    livesRemaining: v.optional(v.number()),
    status: duelStatusValidator,
    createdAt: v.number(),

    currentItemIndex: v.number(),
    itemOrder: v.array(v.number()),
    challengerAnswered: v.boolean(),
    opponentAnswered: v.boolean(),
    challengerScore: v.number(),
    opponentScore: v.number(),
    challengerPerfectRun: v.optional(v.boolean()),
    opponentPerfectRun: v.optional(v.boolean()),
    duelDifficultyPreset: duelDifficultyPresetValidator,
    duelMode: duelModeValidator,

    questionStartTime: v.optional(v.number()),
    questionTimerPausedAt: v.optional(v.number()),
    questionTimerPausedBy: v.optional(playerRoleValidator),

    challengerLastAnswer: v.optional(v.string()),
    opponentLastAnswer: v.optional(v.string()),

    hintRequestedBy: v.optional(playerRoleValidator),
    hintAccepted: v.optional(v.boolean()),
    hintPoolUsed: v.array(hintTypeValidator),
    currentQuestionHintFired: v.boolean(),
    // Effects are per language, because options and tiles are. The hint budget
    // and the time bonus stay shared.
    currentQuestionHintEffects: v.optional(perLanguage(duelHintEffectsValidator)),

    // PvE sentence hint pool (separate budget from the word `hintPoolUsed`).
    // Cumulative per duel; the per-question effect fields below are cleared on
    // advance via `getHintClearFields`.
    sentenceHintPoolUsed: v.array(sentenceHintTypeValidator),
    // Single source of truth for the round's accumulated hint time bonus (s).
    currentQuestionTimerBonusSeconds: v.optional(v.number()),

    countdownPausedBy: v.optional(playerRoleValidator),
    countdownUnpauseRequestedBy: v.optional(playerRoleValidator),
    countdownPausedAt: v.optional(v.number()),
    countdownSkipRequestedBy: v.optional(v.array(playerRoleValidator)),

    challengerSabotage: v.optional(sabotageValidator),
    opponentSabotage: v.optional(sabotageValidator),
    challengerSabotagesUsed: v.optional(v.number()),
    opponentSabotagesUsed: v.optional(v.number()),

    // Relay-mode state. Only set when duelMode === "relay"; absent otherwise.
    // Indices below are positions into itemOrder (same basis as duelQuestions).
    relayPicker: v.optional(playerRoleValidator),
    relayPhase: v.optional(relayPhaseValidator),
    relayAssignedIndex: v.optional(v.number()),
    relayResolvedIndices: v.optional(v.array(v.number())),
    relayHardUpgradeIndices: v.optional(v.array(v.number())),
    relayHardBudget: v.optional(relayHardBudgetValidator),
    relayAnswerStartedAt: v.optional(v.number()),
    relayTimeoutScheduledFunctionId: v.optional(v.id("_scheduled_functions")),
    relayLastResult: v.optional(relayLastResultValidator),

    // PvE turn-by-turn (TbT) state. Only set when duelMode === "tbt". Players
    // alternate turns; `tbtTurn` is whose tap is next. They share ONE sentence
    // board, or have one each when they learn different languages (see
    // `getTbtBoardRole`). Timing rides on the shared `questionStartTime` (one
    // budget per sentence), same as the word/sentence duels — there is no
    // per-turn clock or scheduler.
    tbtTurn: v.optional(playerRoleValidator),
    // The last tile tapped on each board that was WRONG (placed nothing), keyed
    // by board role. Lingers as a subtle marker so the next player on that board
    // can see what was tried; cleared by a correct placement on the same board
    // and on sentence advance.
    tbtLastWrongTiles: v.optional(
      v.object({
        challenger: v.optional(v.number()),
        opponent: v.optional(v.number()),
      })
    ),
    // Per-(questionIndex, role) sentence-round progress. The server is the only
    // authority — see `sentenceProgressEntryValidator` above.
    sentenceProgress: v.optional(v.array(sentenceProgressEntryValidator)),

    seed: v.number(),
  })
    .index("by_challenger", ["challengerId"])
    .index("by_opponent", ["opponentId"])
    .index("by_weeklyGoalId", ["weeklyGoalId"]),

  // -------------------------------------------
  // Solo Practice Sessions Table
  // -------------------------------------------
  soloPracticeSessions: defineTable({
    userId: v.id("users"),
    ...sessionSourceFields,
    // Solo practice always belongs to a weekly goal, so weeklyGoalId is required here.
    weeklyGoalId: v.id("weeklyGoals"),
    language: learningLanguageValidator,
    sessionItems: v.array(sessionItemValidator),
    sourceType: soloPracticeSourceTypeValidator,
    status: soloPracticeStatusValidator,
    completedAt: v.optional(v.number()),
    masteredItemIndices: v.optional(v.array(v.number())),
    progressUpdatedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_weeklyGoalId", ["weeklyGoalId"]),

  // -------------------------------------------
  // Weekly Goals Table
  // -------------------------------------------
  weeklyGoals: defineTable({
    creatorId: v.id("users"),
    mode: weeklyGoalModeValidator,
    partnerId: v.optional(v.id("users")),
    // The language each participant practices this goal in. Editable while the
    // goal is a draft, frozen once it is locked.
    creatorLanguage: learningLanguageValidator,
    partnerLanguage: v.optional(learningLanguageValidator),
    themes: v.array(
      v.object({
        themeId: v.id("themes"),
        themeName: v.string(),
        creatorCompleted: v.boolean(),
        partnerCompleted: v.optional(v.boolean()),
      })
    ),
    creatorLocked: v.boolean(),
    partnerLocked: v.optional(v.boolean()),
    lockedAt: v.optional(v.number()),
    endDate: v.optional(v.number()),
    miniBossStatus: weeklyGoalBossStatusValidator,
    bigBossStatus: weeklyGoalBossStatusValidator,
    status: weeklyGoalLifecycleStatusValidator,
    completedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_creator", ["creatorId"])
    .index("by_partner", ["partnerId"])
    .index("by_status_createdAt", ["status", "createdAt"])
    .index("by_status_endDate", ["status", "endDate"]),

  // -------------------------------------------
  // Weekly Goal Spaced Repetition Table
  // -------------------------------------------
  weeklyGoalRepetitions: defineTable({
    weeklyGoalId: v.id("weeklyGoals"),
    userId: v.id("users"),
    completedSteps: v.array(
      v.object({
        completedAt: v.number(),
        completedVia: v.union(v.literal("duel"), v.literal("solo_practice")),
        duelId: v.optional(v.id("duels")),
        soloPracticeSessionId: v.optional(v.id("soloPracticeSessions")),
      })
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_goal", ["weeklyGoalId"])
    .index("by_goal_user", ["weeklyGoalId", "userId"]),

  // -------------------------------------------
  // Weekly Goal Theme Snapshots Table
  // -------------------------------------------
  weeklyGoalThemeSnapshots: defineTable(
    v.union(
      v.object({
        weeklyGoalId: v.id("weeklyGoals"),
        originalThemeId: v.id("themes"),
        order: v.number(),
        name: v.string(),
        description: v.string(),
        contentType: v.literal("word"),
        wordType: wordTypeValidator,
        words: v.array(themeWordValidator),
        lockedAt: v.number(),
        createdAt: v.number(),
      }),
      v.object({
        weeklyGoalId: v.id("weeklyGoals"),
        originalThemeId: v.id("themes"),
        order: v.number(),
        name: v.string(),
        description: v.string(),
        contentType: v.literal("sentence"),
        sentenceRounds: v.array(themeSentenceRoundValidator),
        lockedAt: v.number(),
        createdAt: v.number(),
      })
    )
  )
    .index("by_weeklyGoal", ["weeklyGoalId"])
    .index("by_weeklyGoal_order", ["weeklyGoalId", "order"])
    .index("by_originalTheme", ["originalThemeId"]),

  // -------------------------------------------
  // Notifications Table
  // -------------------------------------------
  notifications: defineTable(v.union(
    v.object({ ...notificationFields, type: v.literal("friend_request"), payload: friendRequestPayloadValidator }),
    v.object({ ...notificationFields, type: v.literal("challenge_invite"), payload: challengeInvitePayloadValidator }),
    v.object({ ...notificationFields, type: v.literal("weekly_goal_invitation"), payload: weeklyGoalPayloadValidator }),
    v.object({ ...notificationFields, type: v.literal("weekly_goal_draft_expiring"), payload: draftExpiringPayloadValidator })
  ))
    .index("by_recipient", ["toUserId", "status"])
    .index("by_type_status", ["type", "toUserId", "status"])
    .index("by_type", ["type", "toUserId"])
    .index("by_type_only", ["type"])
    .index("by_type_status_createdAt", ["type", "status", "createdAt"]),

  // -------------------------------------------
  // Notification Preferences Table
  // -------------------------------------------
  notificationPreferences: defineTable({
    userId: v.id("users"),

    // Challenge Invites
    challengeInviteEmailsEnabled: v.boolean(),
    challengeInviteEmailEnabled: v.boolean(),

    // Weekly Goals
    weeklyGoalEmailsEnabled: v.boolean(),
    weeklyGoalInviteEmailEnabled: v.boolean(),
    weeklyGoalAcceptedEmailEnabled: v.boolean(),
    weeklyGoalLockedEmailEnabled: v.boolean(),
    weeklyGoalDailyReminderEmailEnabled: v.boolean(),
    weeklyGoalGracePeriodReminderEmailEnabled: v.boolean(),
    weeklyGoalDraftExpiringEmailEnabled: v.boolean(),
    weeklyGoalReminder1EmailEnabled: v.boolean(),
    weeklyGoalReminder1OffsetMinutes: v.number(),
    weeklyGoalReminder2EmailEnabled: v.boolean(),
    weeklyGoalReminder2OffsetMinutes: v.number(),

    updatedAt: v.number(),
  }).index("by_userId", ["userId"]),

  // -------------------------------------------
  // Email Notification Log Table (idempotency)
  // -------------------------------------------
  emailNotificationLog: defineTable({
    toUserId: v.id("users"),
    trigger: emailNotificationTriggerValidator,
    status: v.union(v.literal("pending"), v.literal("sent"), v.literal("failed")),
    challengeId: v.optional(v.id("challenges")),
    weeklyGoalId: v.optional(v.id("weeklyGoals")),
    dedupeKey: v.optional(v.string()),
    claimedAt: v.optional(v.number()),
    sentAt: v.optional(v.number()),
    failedAt: v.optional(v.number()),
  })
    .index("by_user_trigger_weeklyGoal", ["toUserId", "trigger", "weeklyGoalId"])
    .index("by_user_trigger_weeklyGoal_dedupeKey", [
      "toUserId",
      "trigger",
      "weeklyGoalId",
      "dedupeKey",
    ])
    .index("by_user_trigger_challenge", ["toUserId", "trigger", "challengeId"])
    .index("by_sentAt", ["sentAt"]),
});
