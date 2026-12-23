import type { Id } from "@/convex/_generated/dataModel";
import type { DuelDifficultyPreset } from "@/lib/difficultyUtils";
import type { DuelMode } from "@/lib/duelMode";

export type ModalState = "none" | "soloPractice" | "challenge" | "waiting";

export interface CreateChallengeOptions {
  opponentId: Id<"users">;
  themeIds: Id<"themes">[];
  duelDifficultyPreset?: DuelDifficultyPreset;
  duelMode: DuelMode;
}

/** What the lobby dialogs show of a friend or the viewer. */
export interface LobbyUser {
  _id: Id<"users">;
  name?: string;
  nickname?: string;
  discriminator?: number;
}

export interface PendingChallenge {
  challenge: { _id: Id<"challenges"> };
  challenger: Omit<LobbyUser, "_id"> | null;
}
