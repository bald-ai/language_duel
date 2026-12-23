"use client";

import type { ReactNode } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { ModalPortal } from "./ModalPortal";

interface ModalShellProps {
  children: ReactNode;
  title: string;
  maxHeight?: boolean;
  /** Optional data-testid placed on the modal root, for feature-specific modals. */
  dataTestId?: string;
}

export function ModalShell({
  children,
  title,
  maxHeight = false,
  dataTestId,
}: ModalShellProps) {
  const colors = useAppearanceColors();

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 bg-black/50 z-[70] overflow-y-auto"
        data-modal-shell="true"
        data-testid={dataTestId}
      >
        <div className="min-h-full flex items-center justify-center p-4">
          <div
            className={[
              "w-full max-w-md rounded-3xl border-2 p-5 sm:p-6 backdrop-blur-sm",
              maxHeight ? "max-h-[80vh] flex flex-col min-h-0" : "",
            ].join(" ")}
            style={{
              backgroundColor: colors.background.elevated,
              borderColor: colors.primary.dark,
              boxShadow: `0 20px 60px ${colors.primary.glow}`,
            }}
          >
            <h2
              className="title-font text-xl sm:text-2xl font-bold text-center mb-4 flex-shrink-0"
              style={{ color: colors.text.DEFAULT }}
            >
              {title}
            </h2>
            {children}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
