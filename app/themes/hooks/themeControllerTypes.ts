import type { Id } from "@/convex/_generated/dataModel";
import type { ThemeWithOwner } from "@/convex/themes";
import type { WordEntry } from "@/lib/types";
import type { LearningLanguage } from "@/lib/languages";
import type { WordType } from "../constants";

export interface DeleteConfirmState {
  type: "theme" | "word";
  themeId?: Id<"themes">;
  themeName?: string;
  wordIndex?: number;
  wordName?: string;
  /** Other languages that lose the word too. */
  otherLanguages?: LearningLanguage[];
}

export type NewThemeDraft = {
  name: string;
  description: string;
  /** The language the generated words are in. */
  language: LearningLanguage;
  words: WordEntry[];
  wordType: WordType;
  visibility: "private" | "shared";
  friendsCanEdit: boolean;
  saveRequestId: string;
};

export type SelectedThemeState =
  | {
      kind: "saved";
      theme: Extract<ThemeWithOwner, { contentType: "word" }>;
      /** The language open in the editor. */
      language: LearningLanguage;
    }
  | { kind: "unsaved"; draft: NewThemeDraft }
  | null;
