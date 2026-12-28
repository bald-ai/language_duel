"use client";

import dynamic from "next/dynamic";
import type { useOwnWordsLobby } from "./useOwnWordsLobby";

const OwnWordsDuelModal = dynamic(
  () => import("@/app/components/modals/OwnWordsDuelModal").then((mod) => mod.OwnWordsDuelModal),
  { loading: () => null }
);
const OwnWordsInviteModal = dynamic(
  () => import("@/app/components/modals/OwnWordsInviteModal").then((mod) => mod.OwnWordsInviteModal),
  { loading: () => null }
);
const WaitingModal = dynamic(
  () => import("@/app/components/modals/WaitingModal").then((mod) => mod.WaitingModal),
  { loading: () => null }
);

/** The own-words screen that is open right now, if any. */
export function OwnWordsLobbyModals({ lobby }: { lobby: ReturnType<typeof useOwnWordsLobby> }) {
  switch (lobby.screen.name) {
    case "closed":
      return null;
    case "create":
      return (
        <OwnWordsDuelModal
          users={lobby.users}
          viewer={lobby.viewer}
          themes={lobby.themes}
          invites={lobby.invites}
          isCreating={lobby.isCreating}
          onCreate={(options) => void lobby.create(options)}
          onOpenInvite={lobby.openInvite}
          onClose={lobby.close}
          onNavigateToThemes={lobby.navigateToThemes}
        />
      );
    case "invite":
      return <OwnWordsInviteModal challengeId={lobby.screen.challengeId} onClose={lobby.close} />;
    case "waiting":
      return (
        <WaitingModal
          isCancelling={lobby.isCancelling}
          onCancel={() => void lobby.cancelWaiting()}
          message="Keep this screen open. The duel starts as soon as your friend has picked their words."
        />
      );
  }
}
