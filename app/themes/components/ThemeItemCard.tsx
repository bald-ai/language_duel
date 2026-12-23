"use client";

import type { ReactNode } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import type { ThemeColors } from "@/lib/appearance";

const getIssueStyle = (colors: ThemeColors) => ({
  backgroundColor: `${colors.status.danger.DEFAULT}1A`,
  borderColor: `${colors.status.danger.DEFAULT}66`,
  color: colors.status.danger.light,
});

interface ThemeItemCardProps {
  itemLabel: "Word" | "Sentence";
  index: number;
  hasIssue: boolean;
  issueMessage: string | null;
  canEdit: boolean;
  hasAudio: boolean;
  isPlaying: boolean;
  onPlay: () => void;
  onDelete: () => void;
  dataTestId: string;
  /** Prefix for the test ids of the parts, such as `-delete`. */
  dataTestIdBase: string;
  children: ReactNode;
}

/** One word or sentence in the theme editor: number, issue, audio and delete around its fields. */
export function ThemeItemCard({
  itemLabel,
  index,
  hasIssue,
  issueMessage,
  canEdit,
  hasAudio,
  isPlaying,
  onPlay,
  onDelete,
  dataTestId,
  dataTestIdBase,
  children,
}: ThemeItemCardProps) {
  const colors = useAppearanceColors();
  const itemName = itemLabel.toLowerCase();

  return (
    <div
      className="rounded-[22px] p-[18px]"
      style={{
        backgroundColor: colors.background.elevated,
        border: `2px solid ${colors.primary.DEFAULT}80`,
        boxShadow: "0 16px 40px rgba(0,0,0,0.10)",
      }}
      data-testid={dataTestId}
    >
      <div className="flex items-center gap-2 mb-1">
        <div
          className="w-6 h-6 rounded-full border-2 flex items-center justify-center text-xs font-bold"
          style={
            hasIssue
              ? { ...getIssueStyle(colors), borderColor: colors.status.danger.dark }
              : {
                  backgroundImage: `linear-gradient(135deg, ${colors.primary.DEFAULT}, ${colors.primary.dark})`,
                  borderColor: "transparent",
                  color: "#FFFFFF",
                  boxShadow: `0 3px 8px ${colors.primary.glow}`,
                }
          }
          data-testid={`${dataTestIdBase}-number-badge`}
        >
          {index + 1}
        </div>
        <span
          className="text-xs font-semibold tracking-wider uppercase"
          style={{ color: colors.text.muted }}
        >
          {itemLabel}
        </span>
        {issueMessage && (
          <span
            className="ml-2 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.18em]"
            style={getIssueStyle(colors)}
            data-testid={`${dataTestIdBase}-issue-badge`}
          >
            Issue
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={onPlay}
            disabled={!hasAudio}
            className="p-1.5 rounded-lg border-2 transition hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              backgroundColor: `${colors.secondary.DEFAULT}1A`,
              borderColor: `${colors.secondary.DEFAULT}66`,
              color: colors.secondary.light,
            }}
            title={hasAudio ? "Play generated TTS" : `Generate TTS for this ${itemName} first`}
            data-testid={`${dataTestIdBase}-play-tts`}
          >
            <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              {isPlaying ? (
                <path d="M5 4h3v12H5V4zm7 0h3v12h-3V4z" />
              ) : (
                <>
                  <path d="M4 7.5A1.5 1.5 0 015.5 6H8l3-2v12l-3-2H5.5A1.5 1.5 0 014 12.5v-5z" />
                  <path d="M13.8 6.6a1 1 0 011.4 0 4.8 4.8 0 010 6.8 1 1 0 11-1.4-1.4 2.8 2.8 0 000-4 1 1 0 010-1.4z" />
                </>
              )}
            </svg>
          </button>
          {canEdit && (
            <button
              onClick={onDelete}
              className="p-1.5 rounded-lg border-2 transition hover:brightness-110"
              style={{
                backgroundColor: "transparent",
                borderColor: `${colors.neutral.DEFAULT}52`,
                color: colors.text.muted,
              }}
              title={`Delete ${itemName}`}
              data-testid={`${dataTestIdBase}-delete`}
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                <line x1="10" y1="11" x2="10" y2="17" />
                <line x1="14" y1="11" x2="14" y2="17" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {children}

      {issueMessage && (
        <div
          className="mt-3 rounded-lg border px-3 py-2 text-xs font-semibold"
          style={{
            backgroundColor: `${colors.status.danger.DEFAULT}14`,
            borderColor: `${colors.status.danger.DEFAULT}55`,
            color: colors.status.danger.light,
          }}
          data-testid={`${dataTestIdBase}-issue-message`}
        >
          {issueMessage}
        </div>
      )}
    </div>
  );
}

interface ThemeItemFieldProps {
  label: string;
  value: string;
  isInvalid: boolean;
  canEdit: boolean;
  onEdit: () => void;
  dataTestId: string;
}

const getEditableClassName = (canEdit: boolean) =>
  canEdit ? "cursor-pointer hover:brightness-110" : "cursor-default";

/** The English side of an item: a bar with an accent rail down the left edge. */
export function ThemeItemPromptField({
  label,
  value,
  isInvalid,
  canEdit,
  onEdit,
  dataTestId,
}: ThemeItemFieldProps) {
  const colors = useAppearanceColors();
  const accent = isInvalid ? colors.status.danger.DEFAULT : colors.primary.DEFAULT;

  return (
    <button
      onClick={onEdit}
      disabled={!canEdit}
      data-invalid={isInvalid}
      className={`w-full px-3 py-2 rounded-r-xl text-sm font-medium transition text-left mt-2.5 mb-3 ${getEditableClassName(canEdit)}`}
      style={{ borderLeft: `4px solid ${accent}`, backgroundColor: `${accent}1A` }}
      data-testid={dataTestId}
    >
      <div
        className="text-[10px] mb-1 uppercase tracking-wider font-semibold"
        style={{ color: isInvalid ? colors.status.danger.light : colors.primary.dark }}
      >
        {label}
      </div>
      <div className="font-semibold" style={{ color: colors.text.DEFAULT }}>
        {value || <span style={{ color: colors.text.muted }}>—</span>}
      </div>
    </button>
  );
}

/** One wrong answer or distractor tile. */
export function ThemeItemWrongField({
  label,
  value,
  isInvalid,
  canEdit,
  onEdit,
  dataTestId,
}: ThemeItemFieldProps) {
  const colors = useAppearanceColors();

  return (
    <button
      onClick={onEdit}
      disabled={!canEdit}
      data-invalid={isInvalid}
      className={`p-2 border-2 rounded-xl text-sm font-medium transition text-center ${getEditableClassName(canEdit)}`}
      style={
        isInvalid
          ? getIssueStyle(colors)
          : {
              backgroundColor: `${colors.cta.DEFAULT}1A`,
              borderColor: `${colors.cta.light}66`,
              color: colors.text.DEFAULT,
            }
      }
      data-testid={dataTestId}
    >
      <div
        className="text-[10px] mb-1 uppercase tracking-wider font-semibold"
        style={{ color: isInvalid ? colors.status.danger.light : colors.cta.dark }}
      >
        {label}
      </div>
      {value || <span style={{ color: colors.text.muted }}>—</span>}
    </button>
  );
}

/** Tinted panel behind the Spanish side of an item. */
export function getSpanishStageStyle(colors: ThemeColors, isInvalid: boolean) {
  return isInvalid
    ? {
        borderColor: `${colors.status.danger.DEFAULT}66`,
        background: `${colors.status.danger.DEFAULT}14`,
      }
    : {
        borderColor: `${colors.secondary.DEFAULT}52`,
        background: `linear-gradient(160deg, ${colors.secondary.DEFAULT}29, ${colors.secondary.DEFAULT}0D)`,
      };
}

export const editTextClassName =
  "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold uppercase tracking-wider";

export const getEditTextStyle = (colors: ThemeColors) => ({
  color: colors.secondary.dark,
  backgroundColor: `${colors.background.elevated}B3`,
  borderColor: `${colors.secondary.DEFAULT}73`,
});

export function EditTextLabel() {
  return (
    <>
      <svg className="w-3 h-3" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path d="M13.586 3.586a2 2 0 112.828 2.828l-8.5 8.5a2 2 0 01-.878.51l-3 .857a.5.5 0 01-.618-.618l.857-3a2 2 0 01.51-.878l8.5-8.5z" />
      </svg>
      Edit text
    </>
  );
}
