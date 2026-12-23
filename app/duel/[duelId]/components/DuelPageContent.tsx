"use client";

import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import type { ViewerSafeDuel } from "@/convex/helpers/viewerSafeDuel";
import { cssVarColors as colors } from "@/app/components/themeCssVars";
import DuelSession from "../DuelSession";

type DuelData = FunctionReturnType<typeof api.duels.getDuel>;

function FullScreenMessage({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="min-h-screen flex items-center justify-center"
      style={{
        backgroundColor: colors.background.DEFAULT,
        color: colors.text.DEFAULT,
      }}
    >
      {children}
    </div>
  );
}

export function DuelPageContent({
  duelId,
  signedIn,
  duelData,
}: {
  duelId: string;
  signedIn: boolean;
  duelData: DuelData | undefined;
}) {
  if (!duelId) return <FullScreenMessage>Invalid duel link.</FullScreenMessage>;
  if (!signedIn) return <FullScreenMessage>Sign in first.</FullScreenMessage>;
  if (duelData === undefined)
    return <FullScreenMessage>Loading duel...</FullScreenMessage>;
  if (duelData === null)
    return (
      <FullScreenMessage>You&apos;re not part of this duel</FullScreenMessage>
    );
  return <LoadedDuelContent duelData={duelData} />;
}

function duelContentMessage(duel: ViewerSafeDuel): string | null {
  if (duel.sessionItems.length === 0)
    return "Duel data is incomplete. Missing session content.";
  if (duel.status === "stopped") return "Redirecting...";
  return null;
}

function LoadedDuelContent({ duelData }: { duelData: NonNullable<DuelData> }) {
  const { duel } = duelData;
  const message = duelContentMessage(duel);
  if (message) return <FullScreenMessage>{message}</FullScreenMessage>;
  return (
    <DuelSession
      duel={duel}
      challenger={duelData.challenger}
      opponent={duelData.opponent}
      viewerRole={duelData.viewerRole}
    />
  );
}
