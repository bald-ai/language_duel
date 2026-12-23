"use client";

import type { ReactNode } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { FormError } from "@/app/components/FormError";
import { ModalShell } from "@/app/components/modals/ModalShell";
import {
  getThemeActionButtonStyle,
  getThemeOutlineButtonStyle,
  themeActionButtonClassName,
  themeOutlineButtonClassName,
} from "./themeStyles";

interface GenerationModalProps {
  title: string;
  submitLabel: string;
  busyLabel: string;
  /** What is being generated, shown under the spinner. */
  busyMessage: string;
  isBusy: boolean;
  canSubmit?: boolean;
  submitVariant?: "primary" | "cta";
  error?: string | null;
  onSubmit: () => void;
  onClose: () => void;
  /** Prefix for the `-modal`, `-error`, `-submit` and `-cancel` test ids. */
  dataTestIdBase: string;
  children: ReactNode;
}

/** Dialog that asks the AI for content: a form, progress while it runs, and the error if it fails. */
export function GenerationModal({
  title,
  submitLabel,
  busyLabel,
  busyMessage,
  isBusy,
  canSubmit = true,
  submitVariant = "primary",
  error,
  onSubmit,
  onClose,
  dataTestIdBase,
  children,
}: GenerationModalProps) {
  const colors = useAppearanceColors();

  return (
    <ModalShell title={title} dataTestId={`${dataTestIdBase}-modal`}>
      <div className="mb-4 space-y-4">{children}</div>

      {isBusy && (
        <div className="mb-4 text-center">
          <div
            className="animate-spin rounded-full h-8 w-8 border-b-2 mx-auto mb-2"
            style={{ borderColor: colors.cta.light }}
          />
          <p className="text-sm" style={{ color: colors.text.muted }}>
            {busyMessage}
          </p>
        </div>
      )}

      {error && !isBusy && (
        <FormError message={error} className="mb-4" dataTestId={`${dataTestIdBase}-error`} />
      )}

      <div className="flex gap-3">
        <button
          onClick={onSubmit}
          disabled={!canSubmit || isBusy}
          className={themeActionButtonClassName}
          style={getThemeActionButtonStyle(submitVariant, colors)}
          data-testid={`${dataTestIdBase}-submit`}
        >
          {isBusy ? busyLabel : submitLabel}
        </button>
        <button
          onClick={onClose}
          disabled={isBusy}
          className={themeOutlineButtonClassName}
          style={getThemeOutlineButtonStyle(colors)}
          data-testid={`${dataTestIdBase}-cancel`}
        >
          Cancel
        </button>
      </div>
    </ModalShell>
  );
}
