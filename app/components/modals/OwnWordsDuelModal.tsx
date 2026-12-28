"use client";

import { useState } from "react";
import type { Id } from "@/convex/_generated/dataModel";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import type { LobbyUser } from "@/hooks/challengeLobby/types";
import type { CreateOwnWordsChallengeOptions } from "@/hooks/useOwnWordsLobby";
import type { DuelDifficultyPreset } from "@/lib/difficultyUtils";
import { countThemeRounds, formatRoundCounts } from "@/lib/duel/ownWords";
import { getLanguageName, resolveLearningLanguage } from "@/lib/languages";
import { formatVisibleUser } from "@/lib/userDisplay";
import { DUEL_DIFFICULTY_OPTIONS } from "./challengeOptions";
import { DifficultySelector } from "./DifficultySelector";
import { OpponentSelector } from "./OpponentSelector";
import type { OwnWordsInvite } from "./OwnWordsInviteModal";
import { OwnWordsModalFrame, OwnWordsPrimaryButton } from "./OwnWordsModalFrame";
import { getPickedThemes, OwnWordsPicker, type OwnWordsPick } from "./OwnWordsPicker";
import type { ModalTheme } from "./types";
import { translucent, WizardProgress } from "./WizardParts";

const STEPS = ["friend", "words", "level", "review"] as const;
type Step = (typeof STEPS)[number];

const STEP_LABEL: Record<Step, string> = {
  friend: "Friend",
  words: "Words",
  level: "Level",
  review: "Review",
};

const STEP_PROMPT: Record<Step, string> = {
  friend: "Who are you playing?",
  words: "Pick your own words",
  level: "Choose the level",
  review: "Review",
};

interface OwnWordsDuelModalProps {
  users: LobbyUser[] | undefined;
  viewer: LobbyUser | null | undefined;
  themes: ModalTheme[] | undefined;
  invites: OwnWordsInvite[] | undefined;
  isCreating: boolean;
  onCreate: (options: CreateOwnWordsChallengeOptions) => void;
  onOpenInvite: (challengeId: Id<"challenges">) => void;
  onClose: () => void;
  onNavigateToThemes: () => void;
}

/**
 * Start an own-words challenge: pick a friend, your own language and themes, and
 * the level. The friend picks their side when they accept.
 */
export function OwnWordsDuelModal({
  users,
  viewer,
  themes,
  invites,
  isCreating,
  onCreate,
  onOpenInvite,
  onClose,
  onNavigateToThemes,
}: OwnWordsDuelModalProps) {
  const colors = useAppearanceColors();
  const [step, setStep] = useState<Step>("friend");
  const [direction, setDirection] = useState<"forward" | "back" | null>(null);
  const [friendId, setFriendId] = useState<Id<"users"> | null>(null);
  const [pickedByViewer, setPickedByViewer] = useState<OwnWordsPick | null>(null);
  const [level, setLevel] = useState<DuelDifficultyPreset>("easy");

  const friend = users?.find((user) => user._id === friendId) ?? null;
  const pick = pickedByViewer ?? { language: resolveLearningLanguage(viewer), themeIds: [] };
  const stepIndex = STEPS.indexOf(step);
  const isReview = step === "review";
  const isStepDone: Record<Step, boolean> = {
    friend: friend !== null,
    words: pick.themeIds.length > 0,
    level: true,
    review: friend !== null && pick.themeIds.length > 0,
  };

  const goTo = (nextStep: Step, nextDirection: "forward" | "back" = "forward") => {
    setDirection(nextDirection);
    setStep(nextStep);
  };

  const handlePrimary = () => {
    if (!isReview) {
      goTo(STEPS[stepIndex + 1]);
      return;
    }
    if (friendId) onCreate({ opponentId: friendId, ...pick, duelDifficultyPreset: level });
  };

  return (
    <OwnWordsModalFrame
      dataTestId="own-words-modal"
      onBack={stepIndex > 0 ? () => goTo(STEPS[stepIndex - 1], "back") : undefined}
      onClose={onClose}
      isBusy={isCreating}
      top={
        <div className="flex-shrink-0 px-7 py-5" style={{ backgroundColor: translucent(colors.text.muted, 4) }}>
          <WizardProgress steps={STEPS} activeStep={step} labels={STEP_LABEL} colors={colors} />
        </div>
      }
      footer={
        <OwnWordsPrimaryButton
          onClick={handlePrimary}
          disabled={!isStepDone[step] || isCreating}
          dataTestId={isReview ? "own-words-modal-create" : "own-words-modal-next"}
        >
          {isReview ? (isCreating ? "Sending..." : "Send challenge") : "Continue"}
        </OwnWordsPrimaryButton>
      }
    >
      <div
        key={step}
        className={direction ? `duel-flow-enter-${direction}` : ""}
        data-testid={`own-words-modal-step-${step}`}
      >
        <p
          className="mb-5 text-center text-xs font-bold uppercase tracking-widest"
          style={{ color: colors.text.muted }}
        >
          {STEP_PROMPT[step]}
        </p>
        {step === "friend" && (
          <div className="space-y-4">
            <InviteRows invites={invites} onOpenInvite={onOpenInvite} />
            <p className="text-center text-sm" style={{ color: colors.text.DEFAULT }}>
              You play your words, your friend plays theirs. Same rounds, same timer, one winner.
            </p>
            <OpponentSelector
              users={users}
              // Without a viewer the list leaves out the "Solo practice" row.
              viewer={null}
              selectedOpponentId={friendId}
              selectedOpponent={friend}
              onSelect={(id) => {
                setFriendId(id);
                goTo("words");
              }}
            />
          </div>
        )}
        {step === "words" && (
          <OwnWordsPicker
            themes={themes}
            value={pick}
            onChange={setPickedByViewer}
            onNavigateToThemes={onNavigateToThemes}
            testIdPrefix="own-words-modal"
          />
        )}
        {step === "level" && (
          <DifficultySelector
            selectedDifficulty={level}
            onSelect={(preset) => {
              setLevel(preset);
              goTo("review");
            }}
          />
        )}
        {isReview && (
          <Review
            friendName={formatVisibleUser(friend, "Your friend")}
            pick={pick}
            pickedThemes={getPickedThemes(themes, pick)}
            level={level}
          />
        )}
      </div>
    </OwnWordsModalFrame>
  );
}

/** Challenges from friends that still need the viewer's words. */
function InviteRows({
  invites,
  onOpenInvite,
}: Pick<OwnWordsDuelModalProps, "invites" | "onOpenInvite">) {
  const colors = useAppearanceColors();
  if (!invites || invites.length === 0) return null;
  return (
    <div className="space-y-2" data-testid="own-words-modal-invites">
      {invites.map((invite) => (
        <div
          key={invite.challengeId}
          className="flex items-center justify-between gap-3 rounded-xl border-2 p-3"
          style={{ backgroundColor: colors.background.DEFAULT, borderColor: colors.primary.dark }}
        >
          <p className="min-w-0 text-sm" style={{ color: colors.text.DEFAULT }}>
            <span className="font-bold">{formatVisibleUser(invite.challenger, "A friend")}</span> is
            waiting for you
          </p>
          <button
            type="button"
            onClick={() => onOpenInvite(invite.challengeId)}
            className="min-h-10 flex-shrink-0 rounded-lg px-3 text-sm font-bold transition hover:brightness-110"
            style={{ backgroundColor: colors.cta.DEFAULT, color: "#ffffff" }}
            data-testid={`own-words-modal-open-${invite.challengeId}`}
          >
            Pick your words
          </button>
        </div>
      ))}
    </div>
  );
}

function Review({
  friendName,
  pick,
  pickedThemes,
  level,
}: {
  friendName: string;
  pick: OwnWordsPick;
  pickedThemes: ModalTheme[];
  level: DuelDifficultyPreset;
}) {
  const colors = useAppearanceColors();
  const rows = [
    { key: "Opponent", value: friendName },
    { key: "You answer in", value: getLanguageName(pick.language) },
    { key: "Your themes", value: pickedThemes.map((theme) => theme.name).join(", ") },
    { key: "You bring", value: formatRoundCounts(countThemeRounds(pickedThemes)) },
    {
      key: "Level",
      value: DUEL_DIFFICULTY_OPTIONS.find((option) => option.preset === level)?.label ?? level,
    },
  ];
  return (
    <div data-testid="own-words-modal-review">
      {rows.map((row) => (
        <div
          key={row.key}
          className="flex items-center justify-between gap-3 border-b py-2.5"
          style={{ borderColor: translucent(colors.primary.DEFAULT, 13) }}
        >
          <span
            className="flex-shrink-0 text-xs font-semibold uppercase tracking-wider"
            style={{ color: colors.text.muted }}
          >
            {row.key}
          </span>
          <span
            className="min-w-0 text-right text-sm font-bold"
            style={{ color: colors.text.DEFAULT }}
          >
            {row.value}
          </span>
        </div>
      ))}
      <p className="mt-4 text-center text-sm" style={{ color: colors.text.muted }}>
        {friendName} picks their own language and themes. Words play against words and sentences
        against sentences. Whoever brings fewer sets the number of rounds.
      </p>
    </div>
  );
}
