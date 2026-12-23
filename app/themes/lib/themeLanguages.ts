import type { ReferenceTranslation } from "@/lib/generate/prompts";
import { LEARNING_LANGUAGES, type LearningLanguage } from "@/lib/languages";
import { normalizeEnglishPrompt, stripAnswerMarker } from "@/lib/stringUtils";
import {
  countItemsWithLanguage,
  getStartedLanguages,
  type EditedRow,
  type LanguageVersions,
  type SentenceVersion,
  type ThemeItems,
  type WordVersion,
} from "@/lib/themes/languageVersions";
import { getThemeItemCount } from "@/lib/themes/themeContent";
import type { SentenceRoundInput } from "@/lib/themes/sentenceTypes";
import type { WordEntry } from "@/lib/types";

/** How far a theme is written in one language. */
export interface ThemeLanguageProgress {
  language: LearningLanguage;
  writtenCount: number;
  itemCount: number;
}

type EditorRow = EditedRow<WordEntry | SentenceRoundInput>;

interface PromptWithVersions {
  prompt: string;
  versions: LanguageVersions<WordVersion | SentenceVersion>;
}

export function getThemeLanguageProgress(theme: ThemeItems): ThemeLanguageProgress[] {
  return LEARNING_LANGUAGES.map((language) => ({
    language,
    writtenCount: countItemsWithLanguage(theme, language),
    itemCount: getThemeItemCount(theme),
  }));
}

/** Open a theme in the player's own language, or in one it is written in. */
export function getEditorLanguage(
  theme: ThemeItems,
  learningLanguage: LearningLanguage
): LearningLanguage {
  const startedLanguages = getStartedLanguages(theme);
  return startedLanguages.includes(learningLanguage)
    ? learningLanguage
    : (startedLanguages[0] ?? learningLanguage);
}

function listPromptsWithVersions(theme: ThemeItems): PromptWithVersions[] {
  return theme.contentType === "word"
    ? theme.words.map(({ word, versions }) => ({ prompt: word, versions }))
    : theme.sentenceRounds.map(({ englishPrompt, versions }) => ({ prompt: englishPrompt, versions }));
}

function getRowPrompt(row: EditorRow): string {
  return "word" in row ? row.word : row.englishPrompt;
}

function toReference({ prompt, versions }: PromptWithVersions): ReferenceTranslation[] {
  const language = LEARNING_LANGUAGES.find((candidate) => versions[candidate]);
  const version = language && versions[language];
  if (!version) return [];
  const translation =
    "answer" in version ? stripAnswerMarker(version.answer) : version.targetSentence;
  return [{ english: prompt, language, translation }];
}

/**
 * The items still to be written in `language`, each with the translation the
 * theme already has. Rows open in the editor count as written.
 */
export function getMissingTranslations(
  theme: ThemeItems,
  rows: readonly EditorRow[],
  language: LearningLanguage
): ReferenceTranslation[] {
  const editedPrompts = rows.map((row) =>
    normalizeEnglishPrompt(row.sourcePrompt ?? getRowPrompt(row))
  );
  return listPromptsWithVersions(theme).flatMap((item) => {
    if (item.versions[language]) return [];
    // English prompts can repeat, so each row covers one item.
    const rowIndex = editedPrompts.indexOf(normalizeEnglishPrompt(item.prompt));
    if (rowIndex !== -1) {
      editedPrompts.splice(rowIndex, 1);
      return [];
    }
    return toReference(item);
  });
}

/** The other languages a row's saved item is written in. Deleting it removes those too. */
export function getOtherLanguagesOfRow(
  theme: ThemeItems,
  row: EditorRow,
  language: LearningLanguage
): LearningLanguage[] {
  if (row.sourcePrompt === undefined) return [];
  const source = normalizeEnglishPrompt(row.sourcePrompt);
  const item = listPromptsWithVersions(theme).find(
    ({ prompt, versions }) => versions[language] && normalizeEnglishPrompt(prompt) === source
  );
  return LEARNING_LANGUAGES.filter((other) => other !== language && item?.versions[other]);
}
