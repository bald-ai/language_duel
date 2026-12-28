"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { LanguageBadge } from "@/app/components/LanguageBadge";
import { useChallengeData } from "@/hooks/challengeLobby/useChallengeData";
import { countThemeRounds, describeSharedRounds, formatRoundCounts } from "@/lib/duel/ownWords";
import { getErrorMessage } from "@/lib/errors";
import { formatVisibleUser } from "@/lib/userDisplay";
import { DUEL_DIFFICULTY_OPTIONS } from "./challengeOptions";
import { JoiningModal } from "./JoiningModal";
import { OwnWordsModalFrame, OwnWordsPrimaryButton } from "./OwnWordsModalFrame";
import { getPickedThemes, OwnWordsPicker, type OwnWordsPick } from "./OwnWordsPicker";

export type OwnWordsInvite = FunctionReturnType<
  typeof api.ownWordsChallenges.getPendingOwnWordsInvites
>[number];

interface OwnWordsInviteModalProps {
  challengeId: Id<"challenges">;
  onClose: () => void;
}

/**
 * Answer an own-words challenge: see what the friend plays, pick your own
 * language and themes, and start.
 */
export function OwnWordsInviteModal({ challengeId, onClose }: OwnWordsInviteModalProps) {
  const router = useRouter();
  const invites = useQuery(api.ownWordsChallenges.getPendingOwnWordsInvites, {});
  const { themes } = useChallengeData(true);
  const acceptChallenge = useMutation(api.ownWordsChallenges.acceptOwnWordsChallenge);
  const declineChallenge = useMutation(api.challenges.declineChallenge);
  const [pickedByViewer, setPickedByViewer] = useState<OwnWordsPick | null>(null);
  const [isStarting, setIsStarting] = useState(false);

  // Once accepted, the invite is gone from the list while the duel opens.
  if (isStarting) return <JoiningModal />;

  const invite = invites?.find((candidate) => candidate.challengeId === challengeId);
  if (!invite) {
    return <InviteNotOpen isLoading={invites === undefined} onClose={onClose} />;
  }

  const challengerName = formatVisibleUser(invite.challenger, "Your friend");
  const pick = pickedByViewer ?? { language: invite.suggestedLanguage, themeIds: [] };
  const rounds = describeSharedRounds(
    countThemeRounds(getPickedThemes(themes, pick)),
    invite.challengerRounds,
    challengerName
  );
  const note = invite.isChallengerReady
    ? rounds.text
    : `${challengerName}'s themes changed and can't be played right now. Ask for a new challenge.`;

  const handleStart = async () => {
    setIsStarting(true);
    try {
      const { duelId } = await acceptChallenge({ challengeId, ...pick });
      router.push(`/duel/${duelId}`);
      onClose();
    } catch (error) {
      console.error("Failed to accept own-words challenge:", error);
      toast.error(getErrorMessage(error, "Failed to start the duel"));
      setIsStarting(false);
    }
  };

  const handleDecline = async () => {
    try {
      await declineChallenge({ challengeId });
      toast.success("Challenge declined");
      onClose();
    } catch (error) {
      console.error("Failed to decline own-words challenge:", error);
      toast.error(getErrorMessage(error, "Failed to decline challenge"));
    }
  };

  return (
    <OwnWordsModalFrame
      dataTestId="own-words-invite"
      onClose={onClose}
      isBusy={false}
      footer={
        <>
          <RoundsNote text={note} />
          <OwnWordsPrimaryButton
            onClick={() => void handleStart()}
            disabled={!invite.isChallengerReady || !rounds.canPlay}
            dataTestId="own-words-invite-start"
          >
            Start duel
          </OwnWordsPrimaryButton>
          <DeclineButton onClick={() => void handleDecline()} />
        </>
      }
    >
      <div className="space-y-5">
        <ChallengerSide invite={invite} challengerName={challengerName} />
        <OwnWordsPicker
          themes={themes}
          value={pick}
          onChange={setPickedByViewer}
          onNavigateToThemes={() => {
            onClose();
            router.push("/themes");
          }}
          testIdPrefix="own-words-invite"
        />
      </div>
    </OwnWordsModalFrame>
  );
}

function ChallengerSide({
  invite,
  challengerName,
}: {
  invite: OwnWordsInvite;
  challengerName: string;
}) {
  const colors = useAppearanceColors();
  const level = DUEL_DIFFICULTY_OPTIONS.find((option) => option.preset === invite.duelDifficultyPreset);
  return (
    <div>
      <p className="mb-3 text-center text-sm" style={{ color: colors.text.muted }}>
        You each play your own words, in the same duel.
      </p>
      <div
        className="rounded-xl border-2 px-4 py-3"
        style={{ backgroundColor: colors.background.DEFAULT, borderColor: `${colors.secondary.DEFAULT}66` }}
        data-testid="own-words-invite-challenger"
      >
        <div className="flex items-center gap-2 text-xs" style={{ color: colors.text.muted }}>
          <span className="min-w-0 truncate">{challengerName} plays</span>
          <LanguageBadge language={invite.challengerLanguage} />
          <span className="ml-auto flex-shrink-0 font-semibold">{level?.label}</span>
        </div>
        <div className="mt-1 text-sm font-bold" style={{ color: colors.text.DEFAULT }}>
          {invite.challengerThemeNames.join(", ")}
        </div>
        <div className="text-xs" style={{ color: colors.text.muted }}>
          {formatRoundCounts(invite.challengerRounds)}
        </div>
      </div>
    </div>
  );
}

function RoundsNote({ text }: { text: string }) {
  const colors = useAppearanceColors();
  return (
    <p
      className="text-center text-sm"
      style={{ color: colors.text.DEFAULT }}
      aria-live="polite"
      data-testid="own-words-invite-rounds"
    >
      {text}
    </p>
  );
}

function DeclineButton({ onClick }: { onClick: () => void }) {
  const colors = useAppearanceColors();
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-10 w-full rounded-xl text-sm font-semibold transition hover:brightness-110"
      style={{ color: colors.status.danger.DEFAULT }}
      data-testid="own-words-invite-decline"
    >
      Decline
    </button>
  );
}

function InviteNotOpen({ isLoading, onClose }: { isLoading: boolean; onClose: () => void }) {
  const colors = useAppearanceColors();
  return (
    <OwnWordsModalFrame
      dataTestId="own-words-invite"
      onClose={onClose}
      isBusy={false}
      footer={
        <OwnWordsPrimaryButton onClick={onClose} disabled={false} dataTestId="own-words-invite-dismiss">
          Close
        </OwnWordsPrimaryButton>
      }
    >
      <p className="py-10 text-center text-sm" style={{ color: colors.text.muted }}>
        {isLoading ? "Loading the challenge..." : "This challenge is no longer open."}
      </p>
    </OwnWordsModalFrame>
  );
}
