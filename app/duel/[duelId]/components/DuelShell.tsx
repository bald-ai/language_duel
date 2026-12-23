"use client";

import type { ReactNode } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { Scoreboard } from "@/app/game/components/duel/Scoreboard";
import { buildDuelViewStyles } from "./duelViewStyles";

interface DuelShellProps {
  myName: string;
  theirName: string;
  myScore: number;
  theirScore: number;
  livesRemaining?: number;
  /** Omit when there is nothing left to exit; hides the button. */
  onExit?: () => void;
  dataTestIdExit?: string;
  dataTestId?: string;
  /** Full-screen layer. Lives outside the card, whose blur would otherwise contain it. */
  overlay?: ReactNode;
  children: ReactNode;
}

/** The frame every duel screen shares: full screen on mobile, a centered card on desktop. */
export function DuelShell({
  myName,
  theirName,
  myScore,
  theirScore,
  livesRemaining,
  onExit,
  dataTestIdExit,
  dataTestId,
  overlay,
  children,
}: DuelShellProps) {
  const colors = useAppearanceColors();
  const styles = buildDuelViewStyles(colors);

  return (
    <main
      className="min-h-dvh md:flex md:items-center md:justify-center md:p-6 lg:p-8"
      style={{ color: colors.text.DEFAULT }}
      data-testid={dataTestId}
    >
      {overlay}
      <div
        className="w-full md:max-w-md lg:max-w-lg md:rounded-2xl md:border md:shadow-2xl flex flex-col min-h-dvh md:min-h-0 md:h-[85vh] md:max-h-[800px] backdrop-blur-xl"
        style={styles.gameContainer}
      >
        <header
          className="flex-shrink-0 flex items-center justify-between p-3 md:p-4 pt-[max(0.75rem,var(--sat))] md:pt-4 border-b"
          style={styles.subtleBorder}
        >
          <Scoreboard
            myName={myName}
            theirName={theirName}
            myScore={myScore}
            theirScore={theirScore}
            livesRemaining={livesRemaining}
          />
          {onExit && (
            <button
              onClick={onExit}
              className="font-bold py-2 px-5 rounded-lg text-base flex-shrink-0 transition hover:brightness-110"
              style={styles.exitButton}
              data-testid={dataTestIdExit}
            >
              Exit Duel
            </button>
          )}
        </header>

        {children}
      </div>
    </main>
  );
}
