"use client";

import type { ReactNode } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { CheckmarkIcon } from "@/app/components/icons";

interface ChoiceRowProps {
  label: string;
  /** Weight of the label; defaults to semibold. */
  labelClassName?: string;
  description?: string;
  icon?: ReactNode;
  /** Shown next to the label, e.g. the weekly goal marker. */
  marker?: ReactNode;
  /** Shown before the tick, e.g. "Default". */
  hint?: string;
  isSelected: boolean;
  /** Set to disable the row; replaces the description. */
  disabledReason?: string;
  onSelect: () => void;
  dataTestId: string;
}

/** Full-width selectable row: opponents, themes, duel modes and difficulties. */
export function ChoiceRow({
  label,
  labelClassName = "font-semibold",
  description,
  icon,
  marker,
  hint,
  isSelected,
  disabledReason,
  onSelect,
  dataTestId,
}: ChoiceRowProps) {
  const colors = useAppearanceColors();
  const isDisabled = Boolean(disabledReason);
  const isHighlighted = isSelected && !isDisabled;
  const detail = disabledReason ?? description;

  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={isDisabled}
      aria-pressed={isSelected}
      title={disabledReason}
      data-testid={dataTestId}
      className="w-full text-left px-4 py-3 rounded-xl border-2 transition hover:brightness-[0.97] flex items-center justify-between gap-2 disabled:cursor-not-allowed disabled:hover:brightness-100"
      style={{
        backgroundColor: isHighlighted ? `${colors.cta.DEFAULT}1A` : colors.background.DEFAULT,
        borderColor: isHighlighted ? colors.cta.DEFAULT : `${colors.text.muted}1A`,
        opacity: isDisabled ? 0.5 : undefined,
      }}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {icon && (
          <span aria-hidden="true" className="text-lg leading-none">
            {icon}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <div
              className={`min-w-0 flex-1 truncate text-sm ${labelClassName}`}
              style={{ color: isSelected ? colors.cta.dark : colors.text.DEFAULT }}
              title={label}
            >
              {label}
            </div>
            {marker}
          </div>
          {detail && (
            <div className="text-xs" style={{ color: colors.text.muted }}>
              {detail}
            </div>
          )}
        </div>
      </div>
      {hint && (
        <span className="text-xs font-semibold" style={{ color: colors.cta.dark }}>
          {hint}
        </span>
      )}
      {isSelected && (
        <div
          className="w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: colors.cta.DEFAULT }}
        >
          <CheckmarkIcon />
        </div>
      )}
    </button>
  );
}
