"use client";

import { useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { OWN_WORDS_DUEL_NAME } from "@/lib/duel/ownWords";
import { BackIcon, CloseIcon, translucent } from "./WizardParts";

const emptySubscribe = () => () => undefined;
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

const roundButtonClassName =
  "grid h-10 w-10 place-items-center rounded-full transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-45";

interface OwnWordsModalFrameProps {
  dataTestId: string;
  /** Left out on the first screen. */
  onBack?: () => void;
  onClose: () => void;
  isBusy: boolean;
  /** Fixed above the scrolling body. */
  top?: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}

/** The panel both own-words screens use, sized like the challenge wizard. */
export function OwnWordsModalFrame({
  dataTestId,
  onBack,
  onClose,
  isBusy,
  top,
  footer,
  children,
}: OwnWordsModalFrameProps) {
  const colors = useAppearanceColors();
  const isMounted = useSyncExternalStore(emptySubscribe, getClientSnapshot, getServerSnapshot);
  if (!isMounted) return null;

  const divider = { borderColor: translucent(colors.text.muted, 12) };
  return createPortal(
    <div
      className="fixed inset-0 z-[70] overflow-y-auto bg-black/50"
      data-modal-shell="true"
      data-testid={dataTestId}
      role="dialog"
      aria-modal="true"
      aria-label={OWN_WORDS_DUEL_NAME}
    >
      <div className="flex min-h-full items-center justify-center p-4">
        <div
          className="flex min-h-0 w-full max-w-[448px] flex-col overflow-hidden rounded-[24px]"
          style={{
            height: "min(640px, calc(100dvh - 32px))",
            backgroundColor: colors.background.elevated,
            boxShadow: `0 24px 70px ${colors.primary.glow}`,
          }}
        >
          <div
            className="flex flex-shrink-0 items-center justify-between gap-2 border-b px-4 py-4"
            style={divider}
          >
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className={roundButtonClassName}
                style={{ color: colors.text.muted }}
                aria-label="Back"
                data-testid={`${dataTestId}-back`}
              >
                <BackIcon />
              </button>
            ) : (
              <span className="h-10 w-10" aria-hidden="true" />
            )}
            <h2
              className="title-font text-center text-[22px] font-bold leading-tight"
              style={{ color: colors.text.DEFAULT }}
            >
              {OWN_WORDS_DUEL_NAME}
            </h2>
            <button
              type="button"
              onClick={onClose}
              disabled={isBusy}
              className={roundButtonClassName}
              style={{ color: colors.text.muted }}
              aria-label="Close"
              data-testid={`${dataTestId}-close`}
            >
              <CloseIcon />
            </button>
          </div>

          <div
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
            style={{ backgroundColor: translucent(colors.text.muted, 4) }}
          >
            {top}
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
          </div>

          <div
            className="flex-shrink-0 space-y-3 border-t p-4"
            style={{ ...divider, backgroundColor: colors.background.elevated }}
          >
            {footer}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function OwnWordsPrimaryButton({
  onClick,
  disabled,
  dataTestId,
  children,
}: {
  onClick: () => void;
  disabled: boolean;
  dataTestId: string;
  children: ReactNode;
}) {
  const colors = useAppearanceColors();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full rounded-2xl px-4 py-4 text-sm font-bold uppercase tracking-widest transition hover:brightness-110 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 sm:text-base"
      style={{
        backgroundImage: `linear-gradient(to bottom, ${colors.cta.light}, ${colors.cta.dark})`,
        color: "#ffffff",
        textShadow: "0 1px 3px rgba(0,0,0,0.35)",
        boxShadow: `0 8px 20px ${colors.cta.glow}`,
      }}
      data-testid={dataTestId}
    >
      {children}
    </button>
  );
}
