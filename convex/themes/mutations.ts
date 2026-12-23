import { ConvexError } from "convex/values";
import type { MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import { getAuthenticatedUser } from "../helpers/auth";
import { computeCreditConsumption } from "../credits";
import { SENTENCE_HINT_REFRESH_CREDITS } from "../../lib/credits/constants";
import { requireThemeOwner, requireThemeEditor } from "../helpers/permissions";
import {
  collectTtsStorageIds,
  deleteUnreferencedStorageIdsForTheme,
} from "../helpers/themeTtsStorage";
import {
  normalizeSaveRequestId,
  normalizeThemeDescription,
  normalizeThemeName,
  normalizeThemeWords,
} from "../../lib/themes/serverValidation";
import {
  buildPlaceholderSentenceWordMeanings,
  hasPlaceholderSentenceWordMeanings,
  normalizeSentenceFreeWordPositions,
  normalizeSentenceRounds,
  normalizeSentenceWordMeanings,
  sentenceTokensChanged,
} from "../../lib/themes/sentenceValidation";
import type { WordType } from "../../lib/themes/wordTypes";
import type {
  SentenceRoundInput,
  ThemeContentType,
} from "../../lib/themes/sentenceTypes";
import type { LearningLanguage } from "../../lib/languages";
import { THEME_MAX_WORD_COUNT } from "../../lib/themes/constants";
import { SENTENCE_MAX_ROUND_COUNT } from "../../lib/themes/sentenceConstants";
import {
  buildThemeSentenceRounds,
  buildThemeWords,
  findRepeatedWord,
  getLanguagesAffectedByRenames,
  getThemeItems,
  dropRowsOfGoneItems,
  mergeThemeSentenceRounds,
  mergeThemeWords,
  projectSentenceRounds,
  projectThemeWords,
  replaceSentenceVersions,
  replaceWordVersions,
  type EditedRow,
  type SentenceRoundRow,
  type ThemeSentenceRound,
  type ThemeWord,
} from "../../lib/themes/languageVersions";
import {
  applyGeneratedTts,
  reconcileThemeSentenceTts,
  reconcileThemeWordTts,
} from "../../lib/themes/tts";
import {
  buildDuplicateSentenceRounds,
  buildDuplicateThemeText,
  buildDuplicateWords,
} from "./archiveDuplicate";
import { cleanupThemeTtsAfterContentUpdate } from "./cleanupHelpers";
import { loadThemeWithViewerAccess } from "../helpers/themeAccess";
import { loadDraftGoalsForUser } from "./listQueries";
import {
  SENTENCE_TTS_PIPELINE_SHAPE,
  WORD_TTS_PIPELINE_SHAPE,
  type GeneratedThemeTtsResult,
  type SentenceRoundWithTts,
  type ThemeWordWithTts,
} from "./ttsPipeline";

export type ThemeVisibility = "private" | "shared";

export type CreateThemeArgs = {
  name: string;
  description: string;
  contentType: ThemeContentType;
  /** The language the words or sentences are in. */
  language: LearningLanguage;
  words?: ThemeWordWithTts[];
  sentenceRounds?: SentenceRoundInput[];
  wordType?: WordType;
  visibility?: ThemeVisibility;
  friendsCanEdit?: boolean;
  saveRequestId?: string;
};

export type UpdateThemeArgs = {
  themeId: Id<"themes">;
  name?: string;
  description?: string;
  /** The language the words or sentences are in. Needed when either is sent. */
  language?: LearningLanguage;
  words?: EditedRow<ThemeWordWithTts>[];
  sentenceRounds?: EditedRow<SentenceRoundInput>[];
  /**
   * Whether a changed English text keeps its other languages. Needed when an
   * item that has them is renamed. See `mergeThemeWords`.
   */
  keepOtherLanguagesOnRename?: boolean;
  /**
   * English texts of the items deleted in the editor, in every language. An item
   * that is only missing from the rows is kept: a partner may have added it.
   */
  removedPrompts?: string[];
};

export type ApplyGeneratedThemeTtsArgs = {
  themeId: Id<"themes">;
  language: LearningLanguage;
  generated: GeneratedThemeTtsResult[];
};

export type ApplyGeneratedThemeTtsResult = {
  applied: number;
  skipped: number;
  rejectedStorageIds: Id<"_storage">[];
};

type SentenceWordMeaningRefreshRound = {
  roundIndex: number;
  englishPrompt: string;
  targetSentence: string;
};

function assertCreateContentMatches(
  contentType: ThemeContentType,
  args: { words?: ThemeWordWithTts[]; sentenceRounds?: SentenceRoundInput[] },
) {
  if (contentType === "word") {
    if (args.sentenceRounds !== undefined) {
      throw new ConvexError({
        code: "INVALID_INPUT",
        message: "Word themes cannot include sentenceRounds",
      });
    }
    if (!args.words) {
      throw new ConvexError({
        code: "INVALID_INPUT",
        message: "Word themes require a words array",
      });
    }
    return;
  }
  if (args.words !== undefined && args.words.length > 0) {
    throw new ConvexError({
      code: "INVALID_INPUT",
      message: "Sentence themes cannot include a words array",
    });
  }
  if (!args.sentenceRounds) {
    throw new ConvexError({
      code: "INVALID_INPUT",
      message: "Sentence themes require a sentenceRounds array",
    });
  }
}

function withPlaceholderWordMeanings<TRound extends SentenceRoundWithTts>(
  round: TRound,
  freeWordPositions = round.freeWordPositions,
): TRowWithSentenceFreeWords<TRound> {
  return {
    ...round,
    wordMeanings: buildPlaceholderSentenceWordMeanings(round.targetSentence),
    freeWordPositions: normalizeSentenceFreeWordPositions(
      round.targetSentence,
      freeWordPositions,
    ),
  };
}

type TRowWithSentenceFreeWords<TRow extends SentenceRoundWithTts> = TRow & {
  wordMeanings: string[];
  freeWordPositions: number[];
};

function buildSentenceWordMeaningRefreshRounds(
  rounds: readonly TRowWithSentenceFreeWords<SentenceRoundWithTts>[],
  roundIndices: readonly number[],
): SentenceWordMeaningRefreshRound[] {
  return roundIndices.flatMap((roundIndex) => {
    const round = rounds[roundIndex];
    if (!round) return [];
    return [
      {
        roundIndex,
        englishPrompt: round.englishPrompt,
        targetSentence: round.targetSentence,
      },
    ];
  });
}

async function scheduleSentenceWordMeaningRefresh(
  ctx: MutationCtx,
  user: Doc<"users">,
  themeId: Id<"themes">,
  language: LearningLanguage,
  rounds: readonly TRowWithSentenceFreeWords<SentenceRoundWithTts>[],
  roundIndices: readonly number[],
) {
  const refreshRounds = buildSentenceWordMeaningRefreshRounds(
    rounds,
    roundIndices,
  );
  if (refreshRounds.length === 0) return;

  // Flat LLM charge per save that needs hints. Out of credits is non-fatal: the
  // save stands and the affected rounds keep their placeholder meanings.
  const charged = computeCreditConsumption(
    user,
    "llm",
    SENTENCE_HINT_REFRESH_CREDITS,
  );
  if (!charged) return;
  await ctx.db.patch(user._id, {
    llmCreditsRemaining: charged.llmCreditsRemaining,
    ttsGenerationsRemaining: charged.ttsGenerationsRemaining,
    creditsMonth: charged.creditsMonth,
  });

  await ctx.scheduler.runAfter(
    0,
    internal.themes.sentenceWordMeanings.refreshSentenceWordMeanings,
    { themeId, language, rounds: refreshRounds },
  );
}

function reconcileSentenceWordMeanings(
  previousRounds: readonly SentenceRoundWithTts[],
  nextRounds: readonly SentenceRoundWithTts[],
): {
  rounds: TRowWithSentenceFreeWords<SentenceRoundWithTts>[];
  refreshRoundIndices: number[];
} {
  const previousByTarget = new Map(
    previousRounds.map((round) => [round.targetSentence, round]),
  );
  const refreshRoundIndices: number[] = [];

  const rounds = nextRounds.map((round, roundIndex) => {
    const sameTargetPrevious = previousByTarget.get(round.targetSentence);
    const sameIndexPrevious = previousRounds[roundIndex];
    const normalizedFreeWordPositions = normalizeSentenceFreeWordPositions(
      round.targetSentence,
      round.freeWordPositions,
    );

    if (sameTargetPrevious) {
      if (sameTargetPrevious.englishPrompt !== round.englishPrompt) {
        refreshRoundIndices.push(roundIndex);
        return withPlaceholderWordMeanings(round, normalizedFreeWordPositions);
      }

      return {
        ...round,
        wordMeanings: normalizeSentenceWordMeanings(
          round.targetSentence,
          sameTargetPrevious.wordMeanings,
        ),
        freeWordPositions: normalizedFreeWordPositions,
      };
    }

    if (
      sameIndexPrevious &&
      sentenceTokensChanged(
        sameIndexPrevious.targetSentence,
        round.targetSentence,
      )
    ) {
      refreshRoundIndices.push(roundIndex);
      return withPlaceholderWordMeanings(round, []);
    }

    const normalizedRound = {
      ...round,
      wordMeanings: normalizeSentenceWordMeanings(
        round.targetSentence,
        round.wordMeanings,
      ),
      freeWordPositions: normalizedFreeWordPositions,
    };
    if (hasPlaceholderSentenceWordMeanings(normalizedRound)) {
      refreshRoundIndices.push(roundIndex);
    }
    return normalizedRound;
  });

  return { rounds, refreshRoundIndices };
}

export async function handleCreateTheme(
  ctx: MutationCtx,
  args: CreateThemeArgs,
): Promise<Id<"themes">> {
  const { user } = await getAuthenticatedUser(ctx);
  const normalizedName = normalizeThemeName(args.name);
  const normalizedDescription = normalizeThemeDescription(args.description);
  const contentType: ThemeContentType = args.contentType;
  assertCreateContentMatches(contentType, args);

  const normalizedSaveRequestId = args.saveRequestId
    ? normalizeSaveRequestId(args.saveRequestId)
    : undefined;

  if (normalizedSaveRequestId) {
    const existingTheme = await ctx.db
      .query("themes")
      .withIndex("by_owner_save_request", (q) =>
        q.eq("ownerId", user._id).eq("saveRequestId", normalizedSaveRequestId),
      )
      .first();

    if (existingTheme) {
      return existingTheme._id;
    }
  }

  if (contentType === "sentence") {
    const normalizedRounds = normalizeSentenceRounds(
      args.sentenceRounds!,
    ) as TRowWithSentenceFreeWords<SentenceRoundWithTts>[];
    const themeId = await ctx.db.insert("themes", {
      name: normalizedName,
      description: normalizedDescription,
      contentType,
      // wordType is intentionally omitted on sentence themes.
      sentenceRounds: buildThemeSentenceRounds(normalizedRounds, args.language),
      createdAt: Date.now(),
      ownerId: user._id,
      ...themeSharingFields(args),
      saveRequestId: normalizedSaveRequestId,
    });
    const refreshRoundIndices = normalizedRounds.flatMap((round, roundIndex) =>
      hasPlaceholderSentenceWordMeanings(round) ? [roundIndex] : [],
    );
    await scheduleSentenceWordMeaningRefresh(
      ctx,
      user,
      themeId,
      args.language,
      normalizedRounds,
      refreshRoundIndices,
    );
    return themeId;
  }

  const normalizedWords = normalizeThemeWords(args.words!);
  return await ctx.db.insert("themes", {
    name: normalizedName,
    description: normalizedDescription,
    contentType,
    wordType: args.wordType || "nouns",
    words: buildThemeWords(normalizedWords, args.language),
    createdAt: Date.now(),
    ownerId: user._id,
    ...themeSharingFields(args),
    saveRequestId: normalizedSaveRequestId,
  });
}

export async function handleUpdateTheme(
  ctx: MutationCtx,
  args: UpdateThemeArgs,
) {
  const { user } = await getAuthenticatedUser(ctx);

  const theme = await requireThemeEditor(ctx, args.themeId, user._id);
  const themeContentType = theme.contentType;

  const { themeId, ...updates } = args;
  // The themes table is a discriminated union, so `Partial<Pick<Doc<"themes">, ...>>`
  // can't carry both branches' fields at once. The mutation routes by
  // `themeContentType` below, so a plain shape is safe here.
  const filteredUpdates: {
    name?: string;
    description?: string;
    words?: ThemeWord[];
    sentenceRounds?: ThemeSentenceRound[];
  } = {};

  if (updates.name !== undefined) {
    filteredUpdates.name = normalizeThemeName(updates.name);
  }
  if (updates.description !== undefined) {
    filteredUpdates.description = normalizeThemeDescription(
      updates.description,
    );
  }

  Object.assign(
    filteredUpdates,
    themeContentType === "sentence"
      ? await buildSentenceContentUpdate(ctx, user, theme, updates)
      : await buildWordContentUpdate(ctx, theme, updates),
  );

  await ctx.db.patch(themeId, filteredUpdates);
  return await ctx.db.get(themeId);
}

export async function handleUpdateThemeVisibility(
  ctx: MutationCtx,
  args: { themeId: Id<"themes">; visibility: ThemeVisibility },
) {
  const { user } = await getAuthenticatedUser(ctx);

  await requireThemeOwner(
    ctx.db,
    args.themeId,
    user._id,
    "You can only change visibility of your own themes",
  );

  await ctx.db.patch(args.themeId, { visibility: args.visibility });
  return await ctx.db.get(args.themeId);
}

export async function handleUpdateThemeFriendsCanEdit(
  ctx: MutationCtx,
  args: { themeId: Id<"themes">; friendsCanEdit: boolean },
) {
  const { user } = await getAuthenticatedUser(ctx);

  await requireThemeOwner(
    ctx.db,
    args.themeId,
    user._id,
    "You can only change edit permissions of your own themes",
  );

  await ctx.db.patch(args.themeId, { friendsCanEdit: args.friendsCanEdit });
  return await ctx.db.get(args.themeId);
}

export async function handleDeleteTheme(
  ctx: MutationCtx,
  args: { themeId: Id<"themes"> },
) {
  const { user } = await getAuthenticatedUser(ctx);

  const theme = await requireThemeOwner(
    ctx.db,
    args.themeId,
    user._id,
    "You can only delete your own themes",
  );

  const draftGoals = await loadDraftGoalsForUser(ctx, user._id);
  const isInDraftGoal = draftGoals.some((goal) =>
    goal.themes.some((goalTheme) => goalTheme.themeId === args.themeId),
  );
  if (isInDraftGoal) {
    throw new ConvexError({
      code: "INVALID_STATE",
      message: "Cannot delete a theme that is part of a draft goal",
    });
  }

  const themeStorageIds = collectTtsStorageIds(getThemeItems(theme));
  await ctx.db.delete(args.themeId);
  await deleteUnreferencedStorageIdsForTheme(
    ctx,
    args.themeId,
    themeStorageIds,
    "[Theme TTS] Failed to delete deleted-theme storage file:",
  );
}

export async function handleDuplicateTheme(
  ctx: MutationCtx,
  args: { themeId: Id<"themes"> },
): Promise<Id<"themes">> {
  const { user } = await getAuthenticatedUser(ctx);

  const theme = await loadThemeWithViewerAccess(ctx, user._id, args.themeId);
  if (!theme) {
    throw new ConvexError({
      code: "NOT_AUTHORIZED",
      message: "You don't have access to this theme",
    });
  }

  const copyFields = {
    ...buildDuplicateThemeText(theme),
    createdAt: Date.now(),
    ownerId: user._id,
    visibility: "private" as const,
  };

  if (theme.contentType === "sentence") {
    return await ctx.db.insert("themes", {
      ...copyFields,
      contentType: "sentence",
      sentenceRounds: buildDuplicateSentenceRounds(theme.sentenceRounds),
    });
  }

  return await ctx.db.insert("themes", {
    ...copyFields,
    contentType: "word",
    wordType: theme.wordType,
    words: buildDuplicateWords(theme.words),
  });
}

export async function handleApplyGeneratedThemeTts(
  ctx: MutationCtx,
  args: ApplyGeneratedThemeTtsArgs,
): Promise<ApplyGeneratedThemeTtsResult> {
  const theme = await ctx.db.get(args.themeId);
  if (!theme) {
    return {
      applied: 0,
      skipped: args.generated.length,
      rejectedStorageIds: args.generated.map((item) => item.storageId),
    };
  }

  if (theme.contentType === "sentence") {
    const { rows, applied, skipped, rejectedStorageIds } = applyGeneratedTts<SentenceRoundRow>(
      SENTENCE_TTS_PIPELINE_SHAPE,
      projectSentenceRounds(theme.sentenceRounds, args.language),
      args.generated,
    );

    if (applied > 0) {
      await ctx.db.patch(args.themeId, {
        sentenceRounds: replaceSentenceVersions(
          theme.sentenceRounds,
          rows,
          args.language,
        ),
      });
    }

    return { applied, skipped, rejectedStorageIds };
  }

  const { rows, applied, skipped, rejectedStorageIds } = applyGeneratedTts(
    WORD_TTS_PIPELINE_SHAPE,
    projectThemeWords(theme.words, args.language),
    args.generated,
  );

  if (applied > 0) {
    await ctx.db.patch(args.themeId, {
      words: replaceWordVersions(theme.words, rows, args.language),
    });
  }

  return { applied, skipped, rejectedStorageIds };
}

export async function handleToggleThemeArchive(
  ctx: MutationCtx,
  args: { themeId: Id<"themes"> },
): Promise<boolean> {
  const { user } = await getAuthenticatedUser(ctx);

  const currentArchived = user.archivedThemeIds || [];
  const isArchived = currentArchived.includes(args.themeId);

  const newArchived = isArchived
    ? currentArchived.filter((id) => id !== args.themeId)
    : [...currentArchived, args.themeId];

  await ctx.db.patch(user._id, { archivedThemeIds: newArchived });
  return !isArchived;
}

function themeSharingFields(
  args: Pick<CreateThemeArgs, "visibility" | "friendsCanEdit">,
) {
  return {
    visibility: args.visibility || "private",
    friendsCanEdit: args.friendsCanEdit ?? false,
  };
}

type ContentUpdates = Omit<UpdateThemeArgs, "themeId">;

function requireContentLanguage(updates: ContentUpdates): LearningLanguage {
  if (updates.language !== undefined) return updates.language;
  throw new ConvexError({
    code: "INVALID_INPUT",
    message: "Content updates must say which language they are in",
  });
}

/**
 * The server never decides on its own to drop what someone wrote in another
 * language, so a rename has to say what happens to it.
 */
function requireRenameChoice(updates: ContentUpdates, affectedLanguageCount: number): boolean {
  if (updates.keepOtherLanguagesOnRename !== undefined) {
    return updates.keepOtherLanguagesOnRename;
  }
  if (affectedLanguageCount === 0) return true;
  throw new ConvexError({
    code: "INVALID_INPUT",
    message: "Changed English text must say whether to keep its other languages",
  });
}

async function buildWordContentUpdate(
  ctx: MutationCtx,
  theme: Extract<Doc<"themes">, { contentType: "word" }>,
  updates: ContentUpdates,
): Promise<{ words?: ThemeWord[] }> {
  if (updates.sentenceRounds !== undefined) {
    throw new ConvexError({
      code: "INVALID_INPUT",
      message: "Word themes don't accept sentenceRounds updates",
    });
  }
  if (updates.words === undefined) return {};

  const language = requireContentLanguage(updates);
  const editedWords = dropRowsOfGoneItems(theme, updates.words);
  if (editedWords.length === 0 && updates.words.length > 0) return {};
  const rows = reconcileThemeWordTts<EditedRow<ThemeWordWithTts>>(
    projectThemeWords(theme.words, language),
    normalizeThemeWords(editedWords),
  );
  const words = mergeThemeWords({
    words: theme.words,
    rows,
    language,
    removedPrompts: updates.removedPrompts ?? [],
    keepOtherLanguagesOnRename: requireRenameChoice(
      updates,
      getLanguagesAffectedByRenames(theme, rows, language).length,
    ),
  });

  const repeatedWord = findRepeatedWord(words);
  if (repeatedWord !== undefined) {
    throw new ConvexError({
      code: "INVALID_INPUT",
      message: `"${repeatedWord}" is already in this theme in another language`,
    });
  }
  requireItemCountWithin(words.length, THEME_MAX_WORD_COUNT, "words");

  await cleanupThemeTtsAfterContentUpdate(ctx, theme._id, theme.words, words);
  return { words };
}

/** Rows are counted per language, so items that miss this language add to them. */
function requireItemCountWithin(count: number, max: number, itemsName: string) {
  if (count <= max) return;
  throw new ConvexError({
    code: "INVALID_INPUT",
    message: `Theme can contain at most ${max} ${itemsName} across its languages`,
  });
}

async function buildSentenceContentUpdate(
  ctx: MutationCtx,
  user: Doc<"users">,
  theme: Extract<Doc<"themes">, { contentType: "sentence" }>,
  updates: ContentUpdates,
): Promise<{ sentenceRounds?: ThemeSentenceRound[] }> {
  if (updates.words !== undefined) {
    throw new ConvexError({
      code: "INVALID_INPUT",
      message: "Sentence themes don't accept word updates",
    });
  }
  if (updates.sentenceRounds === undefined) return {};
  const editedRounds = dropRowsOfGoneItems(theme, updates.sentenceRounds);
  if (editedRounds.length === 0 && updates.sentenceRounds.length > 0) return {};

  // Mirror the word branch: reconcile so audio survives distractor-only
  // edits but is dropped when either side of the sentence changes, then delete
  // the now-orphaned storage files (unless a locked snapshot still references
  // them). Identity is `targetSentence` — see SENTENCE_TTS_SHAPE.
  const language = requireContentLanguage(updates);
  const normalizedRounds = normalizeSentenceRounds(editedRounds) as SentenceRoundWithTts[];
  const previousRounds: SentenceRoundWithTts[] = projectSentenceRounds(
    theme.sentenceRounds,
    language,
  );
  const { rounds: meaningReconciledRounds, refreshRoundIndices } =
    reconcileSentenceWordMeanings(previousRounds, normalizedRounds);
  const reconciledRounds = reconcileThemeSentenceTts<SentenceRoundWithTts>(
    previousRounds,
    meaningReconciledRounds,
  ) as TRowWithSentenceFreeWords<SentenceRoundWithTts>[];
  // Normalizing keeps the row order, so each round still pairs with its edit.
  const rows = reconciledRounds.map((round, index) => ({
    ...round,
    sourcePrompt: editedRounds[index].sourcePrompt,
  }));
  const sentenceRounds = mergeThemeSentenceRounds({
    sentenceRounds: theme.sentenceRounds,
    rows,
    language,
    removedPrompts: updates.removedPrompts ?? [],
    keepOtherLanguagesOnRename: requireRenameChoice(
      updates,
      getLanguagesAffectedByRenames(theme, rows, language).length,
    ),
  });
  requireItemCountWithin(sentenceRounds.length, SENTENCE_MAX_ROUND_COUNT, "sentences");

  await cleanupThemeTtsAfterContentUpdate(
    ctx,
    theme._id,
    theme.sentenceRounds,
    sentenceRounds,
  );
  await scheduleSentenceWordMeaningRefresh(
    ctx,
    user,
    theme._id,
    language,
    reconciledRounds,
    refreshRoundIndices,
  );
  return { sentenceRounds };
}
