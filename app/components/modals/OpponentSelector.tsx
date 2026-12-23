"use client";

import type { Id } from "@/convex/_generated/dataModel";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { formatVisibleUser } from "@/lib/userDisplay";
import type { LobbyUser } from "@/hooks/challengeLobby/types";
import { ChoiceRow } from "./ChoiceRow";

const SOLO_PRACTICE_LABEL = "Solo practice";

interface OpponentSelectorProps {
  users: LobbyUser[] | undefined;
  viewer: LobbyUser | null | undefined;
  selectedOpponentId: Id<"users"> | null;
  selectedOpponent: LobbyUser | null;
  onSelect: (id: Id<"users">) => void;
}

export function OpponentSelector({
  users,
  viewer,
  selectedOpponentId,
  selectedOpponent,
  onSelect,
}: OpponentSelectorProps) {
  const colors = useAppearanceColors();
  const isSelfSelected = viewer != null && selectedOpponentId === viewer._id;

  return (
    <div>
      <div className="max-h-44 overflow-y-auto space-y-2 pr-0.5">
        {viewer && (
          <ChoiceRow
            label={SOLO_PRACTICE_LABEL}
            description="Duel yourself — practice mode"
            isSelected={isSelfSelected}
            onSelect={() => onSelect(viewer._id)}
            dataTestId="duel-modal-opponent-me"
          />
        )}
        {users?.map((user) => (
          <ChoiceRow
            key={user._id}
            label={formatVisibleUser(user, "Unknown")}
            isSelected={selectedOpponentId === user._id}
            onSelect={() => onSelect(user._id)}
            dataTestId={`duel-modal-opponent-${user._id}`}
          />
        ))}
        {!users?.length && (
          <div
            className="text-center p-4 rounded-xl"
            style={{ backgroundColor: colors.background.DEFAULT, color: colors.text.muted }}
          >
            <p className="text-sm">
              {users ? "No other users available to duel." : "Loading opponents..."}
            </p>
          </div>
        )}
      </div>
      {selectedOpponent && (
        <div className="pt-2.5 text-center text-xs" style={{ color: colors.text.muted }}>
          Selected:{" "}
          <span style={{ color: colors.cta.dark }}>
            {isSelfSelected ? SOLO_PRACTICE_LABEL : formatVisibleUser(selectedOpponent, "Unknown")}
          </span>
        </div>
      )}
    </div>
  );
}
