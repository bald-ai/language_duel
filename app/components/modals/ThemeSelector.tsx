"use client";

import { useMemo } from "react";
import type { Id } from "@/convex/_generated/dataModel";
import { WeeklyGoalThemeMarker } from "@/app/components/WeeklyGoalThemeMarker";
import { useWeeklyGoalThemeIds } from "@/hooks/useWeeklyGoalThemeIds";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { CheckmarkIcon } from "@/app/components/icons";
import type { ModalTheme } from "./types";
import { ChoiceRow } from "./ChoiceRow";

type ThemeContentType = ModalTheme["contentType"];

interface ThemeGroup {
  contentType: ThemeContentType;
  label: string;
  themes: ModalTheme[];
}

/**
 * Split the picker list into Words and Sentences sections, preserving the
 * incoming order within each group. Word themes lead so the common case (word
 * duels) stays at the top; a group with no themes is omitted so a single-type
 * library still renders exactly one labelled section.
 */
function groupThemesByContentType(themes: ModalTheme[]): ThemeGroup[] {
  const groups: ThemeGroup[] = [
    { contentType: "word", label: "Words", themes: [] },
    { contentType: "sentence", label: "Sentences", themes: [] },
  ];
  for (const theme of themes) {
    const group = groups.find(
      (candidate) => candidate.contentType === theme.contentType,
    );
    group?.themes.push(theme);
  }
  return groups.filter((group) => group.themes.length > 0);
}

function formatThemeItemCount({ itemCount, contentType }: ModalTheme): string {
  const unit = contentType === "sentence" ? "round" : "word";
  return `${itemCount} ${unit}${itemCount === 1 ? "" : "s"}`;
}

function ThemeGroupHeader({ group, dataTestId }: { group: ThemeGroup; dataTestId: string }) {
  const colors = useAppearanceColors();
  // Sentence themes carry the secondary accent (mirrors the theme-list badges);
  // word themes stay neutral so the two groups read as clearly different.
  const isSentence = group.contentType === "sentence";
  return (
    <div className="flex items-center gap-2 px-1 pt-1 pb-1.5" data-testid={dataTestId}>
      <span
        className="w-2 h-2 rounded-full flex-shrink-0"
        style={{ backgroundColor: isSentence ? colors.secondary.DEFAULT : colors.text.muted }}
      />
      <span
        className="text-[11px] font-bold uppercase tracking-wider"
        style={{ color: isSentence ? colors.secondary.dark : colors.text.muted }}
      >
        {group.label}
      </span>
    </div>
  );
}

interface ThemeSelectorProps {
  themes: ModalTheme[] | undefined;
  selectedThemeIds: Id<"themes">[];
  onThemeIdsChange: (themeIds: Id<"themes">[]) => void;
  onCreateTheme: () => void;
  hideCreateThemeButton?: boolean;
  /** Dense rows that fill the challenge dialog, with a "Selected" summary below. */
  compact?: boolean;
  /** Per-row testid prefix; each row is `${itemTestIdPrefix}-${themeId}`. */
  itemTestIdPrefix?: string;
}

/** Multi-select list of themes, split into words and sentences. */
export function ThemeSelector({
  themes,
  selectedThemeIds,
  onThemeIdsChange,
  onCreateTheme,
  hideCreateThemeButton = false,
  compact = false,
  itemTestIdPrefix = "theme-selector-item",
}: ThemeSelectorProps) {
  const colors = useAppearanceColors();
  const goalThemeIds = useWeeklyGoalThemeIds();
  const themeGroups = useMemo(() => groupThemesByContentType(themes ?? []), [themes]);

  const toggleTheme = (themeId: Id<"themes">) => {
    onThemeIdsChange(
      selectedThemeIds.includes(themeId)
        ? selectedThemeIds.filter((currentThemeId) => currentThemeId !== themeId)
        : [...selectedThemeIds, themeId]
    );
  };

  if (!themes?.length) {
    return (
      <div
        className={`text-center border-2 rounded-2xl ${compact ? "p-4" : "p-6"}`}
        style={{ backgroundColor: colors.background.DEFAULT, borderColor: colors.primary.dark }}
      >
        <p className="text-sm" style={{ color: colors.text.muted }}>
          {themes ? "No themes available yet." : "Loading themes..."}
        </p>
        {themes && !hideCreateThemeButton && (
          <button
            onClick={onCreateTheme}
            className={`border-2 rounded-xl py-2 text-sm font-bold uppercase tracking-widest transition hover:brightness-110 ${
              compact ? "mt-3 px-4" : "mt-4 w-full"
            }`}
            style={{
              backgroundColor: colors.background.elevated,
              borderColor: colors.primary.dark,
              color: colors.text.DEFAULT,
            }}
            data-testid="theme-selector-create"
          >
            {compact ? "Create Theme" : "Create your first theme"}
          </button>
        )}
      </div>
    );
  }

  const Row = compact ? CompactThemeRow : SpaciousThemeRow;
  const groups = themeGroups.map((group) => (
    <div key={group.contentType} className={compact ? "space-y-2" : "space-y-3"}>
      <ThemeGroupHeader group={group} dataTestId={`${itemTestIdPrefix}-group-${group.contentType}`} />
      {group.themes.map((theme) => (
        <Row
          key={theme._id}
          theme={theme}
          isSelected={selectedThemeIds.includes(theme._id)}
          isInWeeklyGoal={goalThemeIds.has(theme._id)}
          onToggle={() => toggleTheme(theme._id)}
          dataTestId={`${itemTestIdPrefix}-${theme._id}`}
        />
      ))}
    </div>
  ));

  if (!compact) return <div className="space-y-3 pb-2">{groups}</div>;

  const selectedThemes = themes.filter((theme) => selectedThemeIds.includes(theme._id));
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="overflow-y-auto space-y-2 pr-0.5 min-h-0 flex-1">{groups}</div>
      {selectedThemes.length > 0 && (
        <div className="pt-2.5 text-center text-xs" style={{ color: colors.text.muted }}>
          Selected:{" "}
          <span style={{ color: colors.cta.dark }}>
            {selectedThemes.length === 1 ? selectedThemes[0].name : `${selectedThemes.length} themes`}
          </span>
        </div>
      )}
    </div>
  );
}

interface ThemeRowProps {
  theme: ModalTheme;
  isSelected: boolean;
  isInWeeklyGoal: boolean;
  onToggle: () => void;
  dataTestId: string;
}

function CompactThemeRow({ theme, isSelected, isInWeeklyGoal, onToggle, dataTestId }: ThemeRowProps) {
  return (
    <ChoiceRow
      label={theme.name}
      description={formatThemeItemCount(theme)}
      marker={isInWeeklyGoal && <WeeklyGoalThemeMarker />}
      isSelected={isSelected}
      onSelect={onToggle}
      dataTestId={dataTestId}
    />
  );
}

function SpaciousThemeRow({ theme, isSelected, isInWeeklyGoal, onToggle, dataTestId }: ThemeRowProps) {
  const colors = useAppearanceColors();
  const outlineColor = isSelected ? colors.cta.DEFAULT : colors.primary.dark;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={isSelected}
      className="w-full text-left p-4 border-2 rounded-2xl transition hover:brightness-[0.97] flex items-center justify-between gap-3"
      style={{ backgroundColor: colors.background.DEFAULT, borderColor: outlineColor }}
      data-testid={dataTestId}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <div
            className="font-semibold text-base truncate flex-1 min-w-0"
            style={{ color: colors.text.DEFAULT }}
            title={theme.name}
          >
            {theme.name}
          </div>
          {isInWeeklyGoal && <WeeklyGoalThemeMarker />}
        </div>
        <div className="text-sm" style={{ color: colors.text.muted }}>
          {formatThemeItemCount(theme)}
        </div>
      </div>
      <div
        className="w-6 h-6 rounded-full border-2 flex items-center justify-center flex-shrink-0"
        style={{
          borderColor: outlineColor,
          backgroundColor: isSelected ? colors.cta.DEFAULT : "transparent",
        }}
      >
        {isSelected && <CheckmarkIcon className="w-3.5 h-3.5" />}
      </div>
    </button>
  );
}
