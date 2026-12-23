/**
 * Converts a Convex export from before learning languages existed, when every
 * theme and duel was Spanish, to the per-language shape in convex/schema.ts.
 *
 *   npx tsx scripts/convert-export-to-language-versions.ts <export-dir> <output-dir>
 *
 * It only reads the unzipped export and writes one `<table>.jsonl` per table
 * whose shape changed. It never talks to a deployment. See
 * docs/language-versions-data-conversion.md for the whole procedure.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { caseSentenceTile } from "../lib/sentenceGameplay/displayTile";
import type { LearningLanguage } from "../lib/languages";
import { stripAnswerMarker } from "../lib/stringUtils";

const STORED_LANGUAGE: LearningLanguage = "es";
const BOTH_PLAYERS = { challenger: STORED_LANGUAGE, opponent: STORED_LANGUAGE };

type Row = Record<string, unknown>;

/** Drops the keys a row did not have, so optional fields stay absent. */
function definedOnly(row: Row): Row {
  return Object.fromEntries(Object.entries(row).filter(([, value]) => value !== undefined));
}

function requireRows(value: unknown, description: string): Row[] {
  if (!Array.isArray(value)) throw new Error(`${description} is missing`);
  return value as Row[];
}

function convertThemeWord({ word, ...version }: Row): Row {
  if ("versions" in version) throw new Error(`"${String(word)}" is already converted`);
  return { word, versions: { [STORED_LANGUAGE]: version } };
}

function renameTargetSentence({ spanishSentence, ...rest }: Row): Row {
  if (typeof spanishSentence !== "string") {
    throw new Error(`"${String(rest.englishPrompt)}" has no Spanish sentence`);
  }
  return { ...rest, targetSentence: spanishSentence };
}

function convertThemeSentence({ englishPrompt, ...sentence }: Row): Row {
  if ("versions" in sentence) throw new Error(`"${String(englishPrompt)}" is already converted`);
  return { englishPrompt, versions: { [STORED_LANGUAGE]: renameTargetSentence(sentence) } };
}

/** Themes and the copies weekly goals keep of them. */
function convertThemeContent(theme: Row): Row {
  if (theme.contentType === "word") {
    const words = requireRows(theme.words, `words of ${String(theme._id)}`);
    return { ...theme, words: words.map(convertThemeWord) };
  }
  const rounds = requireRows(theme.sentenceRounds, `sentenceRounds of ${String(theme._id)}`);
  return { ...theme, sentenceRounds: rounds.map(convertThemeSentence) };
}

function convertSessionItem(item: Row): Row {
  return item.kind === "sentence" ? renameTargetSentence(item) : item;
}

/** "(Irr)" used to be removed on screen. Now options, and picks of them, are stored without it. */
function convertPick<T>(pick: T): T | string {
  return typeof pick === "string" ? stripAnswerMarker(pick) : pick;
}

function convertQuestion(question: Row): Row {
  if (question.kind !== "sentence") {
    return {
      ...question,
      options: (question.options as string[]).map(convertPick),
      correctOption: convertPick(question.correctOption),
    };
  }
  // Tiles used to be lowercased on screen. Now the stored tile is shown as is.
  const tilePool = (question.tilePool as string[]).map((tile) =>
    caseSentenceTile(tile, null, STORED_LANGUAGE)
  );
  return { ...renameTargetSentence(question), tilePool };
}

function convertDuel({
  sessionItems,
  duelQuestions,
  relayHardQuestions,
  eliminatedOptions,
  currentQuestionHintReveal,
  currentQuestionEliminatedTileIndices,
  currentQuestionRevealedTiles,
  tbtLastWrongTileIndex,
  challengerLastAnswer,
  opponentLastAnswer,
  relayLastResult,
  ...duel
}: Row): Row {
  const hintEffects = definedOnly({
    eliminatedOptions: (eliminatedOptions as string[] | undefined)?.map(convertPick),
    reveal: currentQuestionHintReveal,
    eliminatedTileIndices: currentQuestionEliminatedTileIndices,
    revealedTiles: currentQuestionRevealedTiles,
  });
  return definedOnly({
    ...duel,
    languages: BOTH_PLAYERS,
    challengerLastAnswer: convertPick(challengerLastAnswer),
    opponentLastAnswer: convertPick(opponentLastAnswer),
    relayLastResult: relayLastResult && {
      ...(relayLastResult as Row),
      chosen: convertPick((relayLastResult as Row).chosen),
    },
    decks: {
      [STORED_LANGUAGE]: definedOnly({
        sessionItems: requireRows(sessionItems, `sessionItems of ${String(duel._id)}`).map(
          convertSessionItem
        ),
        duelQuestions: requireRows(duelQuestions, `duelQuestions of ${String(duel._id)}`).map(
          convertQuestion
        ),
        relayHardQuestions: (relayHardQuestions as Row[] | undefined)?.map(convertQuestion),
      }),
    },
    currentQuestionHintEffects:
      Object.keys(hintEffects).length > 0 ? { [STORED_LANGUAGE]: hintEffects } : undefined,
    // The shared Tag Team board is stored under the challenger.
    tbtLastWrongTiles:
      tbtLastWrongTileIndex === undefined ? undefined : { challenger: tbtLastWrongTileIndex },
  });
}

function convertNotification(notification: Row): Row {
  return notification.type === "challenge_invite"
    ? { ...notification, payload: { ...(notification.payload as Row), languages: BOTH_PLAYERS } }
    : notification;
}

/** One converter per table whose shape changed. Other tables stay as they are. */
export const TABLE_CONVERTERS: Record<string, (row: Row) => Row> = {
  themes: convertThemeContent,
  weeklyGoalThemeSnapshots: convertThemeContent,
  challenges: (challenge) => ({ ...challenge, languages: BOTH_PLAYERS }),
  duels: convertDuel,
  soloPracticeSessions: (session) => ({
    ...session,
    language: STORED_LANGUAGE,
    sessionItems: requireRows(session.sessionItems, `sessionItems of ${String(session._id)}`).map(
      convertSessionItem
    ),
  }),
  weeklyGoals: (goal) => ({
    ...goal,
    creatorLanguage: STORED_LANGUAGE,
    ...(goal.mode === "shared" ? { partnerLanguage: STORED_LANGUAGE } : {}),
  }),
  notifications: convertNotification,
};

/** Convert every changed table of an unzipped export. Returns rows per table. */
export function convertExport(exportDir: string, outputDir: string): Record<string, number> {
  if (existsSync(outputDir) && readdirSync(outputDir).length > 0) {
    throw new Error(`${outputDir} is not empty`);
  }
  // Convert everything before writing, so a bad row leaves no half-finished output.
  const converted = Object.entries(TABLE_CONVERTERS).map(([table, convert]) => {
    const documentsPath = join(exportDir, table, "documents.jsonl");
    if (!existsSync(documentsPath)) throw new Error(`${documentsPath} is missing`);
    const rows = readFileSync(documentsPath, "utf8")
      .split("\n")
      .filter((line) => line.trim() !== "")
      .map((line) => convert(JSON.parse(line) as Row));
    return { table, rows };
  });

  mkdirSync(outputDir, { recursive: true });
  for (const { table, rows } of converted) {
    writeFileSync(
      join(outputDir, `${table}.jsonl`),
      rows.map((row) => `${JSON.stringify(row)}\n`).join("")
    );
  }
  return Object.fromEntries(converted.map(({ table, rows }) => [table, rows.length]));
}

function main(): void {
  const [exportDir, outputDir] = process.argv.slice(2);
  if (!exportDir || !outputDir) {
    throw new Error("Usage: convert-export-to-language-versions.ts <export-dir> <output-dir>");
  }
  for (const [table, count] of Object.entries(convertExport(resolve(exportDir), resolve(outputDir)))) {
    console.log(`${table}: ${count} rows`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
