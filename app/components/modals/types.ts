import type { Id } from "@/convex/_generated/dataModel";
import type { LearningLanguage } from "@/lib/languages";

export interface ModalTheme {
  _id: Id<"themes">;
  name: string;
  contentType: "word" | "sentence";
  /** Words for `contentType: "word"`, rounds for `contentType: "sentence"`. */
  itemCount: number;
  /** Languages every item of the theme can be played in. */
  readyLanguages: LearningLanguage[];
}
