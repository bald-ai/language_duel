"use client";

import { Fragment, useMemo, useState } from "react";
import type { Id } from "@/convex/_generated/dataModel";
import { WeeklyGoalThemeMarker } from "@/app/components/WeeklyGoalThemeMarker";
import { useWeeklyGoalThemeIds } from "@/hooks/useWeeklyGoalThemeIds";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import type { ThemeColors } from "@/lib/appearance";
import type { LearningLanguage } from "@/lib/languages";
import { getMissingLanguagesNote, getNoReadyThemeNote } from "./themeLanguages";
import type { ModalTheme } from "./types";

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

function formatThemeItemCount(
  count: number,
  contentType: ThemeContentType,
): string {
  const unit =
    contentType === "sentence"
      ? count === 1
        ? "round"
        : "rounds"
      : count === 1
        ? "word"
        : "words";
  return `${count} ${unit}`;
}

function ThemeGroupHeader({
  label,
  contentType,
  colors,
  dataTestId,
}: {
  label: string;
  contentType: ThemeContentType;
  colors: ThemeColors;
  dataTestId: string;
}) {
  // Sentence themes carry the secondary accent (mirrors the theme-list badges);
  // word themes stay neutral so the two groups read as clearly different.
  const isSentence = contentType === "sentence";
  const dotColor = isSentence ? colors.secondary.DEFAULT : colors.text.muted;
  const labelColor = isSentence ? colors.secondary.dark : colors.text.muted;
  return (
    <div
      className="flex items-center gap-2 px-1 pt-1 pb-1.5"
      data-testid={dataTestId}
    >
      <span
        className="w-2 h-2 rounded-full flex-shrink-0"
        style={{ backgroundColor: dotColor }}
      />
      <span
        className="text-[11px] font-bold uppercase tracking-wider"
        style={{ color: labelColor }}
      >
        {label}
      </span>
    </div>
  );
}

interface ThemeSelectorProps {
  themes: ModalTheme[] | undefined;
  /** Languages the session is played in. Themes missing one cannot be picked. */
  requiredLanguages: readonly LearningLanguage[];
  selectedThemeIds: Id<"themes">[];
  onConfirmSelection: (themeIds: Id<"themes">[]) => void;
  onCreateTheme: () => void;
  emptyMessage?: string;
  confirmLabel?: string;
  draftThemeIds?: Id<"themes">[];
  onDraftThemeIdsChange?: (themeIds: Id<"themes">[]) => void;
  hideConfirmButton?: boolean;
  hideCreateThemeButton?: boolean;
  /** Dense layout for embedding (e.g. the challenge modal): scroll cap + "Selected" summary footer. */
  compact?: boolean;
  /** Lets the compact list grow inside a wizard body that scrolls, instead of scrolling itself. */
  scrollsWithParent?: boolean;
  /** Per-row testid prefix; each row is `${itemTestIdPrefix}-${themeId}`. */
  itemTestIdPrefix?: string;
}

function ThemeCheckmark({ className }: { className: string }) {
  return (
    <svg className={className} fill="white" viewBox="0 0 20 20">
      <path
        fillRule="evenodd"
        d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export function ThemeSelector({
  themes,
  requiredLanguages,
  selectedThemeIds,
  onConfirmSelection,
  onCreateTheme,
  emptyMessage,
  confirmLabel,
  draftThemeIds: controlledDraftThemeIds,
  onDraftThemeIdsChange,
  hideConfirmButton,
  hideCreateThemeButton,
  compact = false,
  scrollsWithParent,
  itemTestIdPrefix = "theme-selector-item",
}: ThemeSelectorProps) {
  const colors = useAppearanceColors();
  const [internalDraftThemeIds, setInternalDraftThemeIds] =
    useState<Id<"themes">[]>(selectedThemeIds);
  const draftThemeIds = controlledDraftThemeIds ?? internalDraftThemeIds;
  const setDraftThemeIds = onDraftThemeIdsChange ?? setInternalDraftThemeIds;
  const goalThemeIds = useWeeklyGoalThemeIds();
  const themeGroups = useMemo(
    () => (themes ? groupThemesByContentType(themes) : []),
    [themes],
  );

  const handleToggleTheme = (themeId: Id<"themes">) => {
    const nextThemeIds = draftThemeIds.includes(themeId)
      ? draftThemeIds.filter((currentThemeId) => currentThemeId !== themeId)
      : [...draftThemeIds, themeId];
    setDraftThemeIds(nextThemeIds);
  };

  if (!themes)
    return <ThemeSelectorLoading colors={colors} compact={compact} />;
  if (themes.length === 0) {
    return (
      <ThemeSelectorEmpty
        colors={colors}
        compact={compact}
        emptyMessage={emptyMessage}
        hideCreateThemeButton={hideCreateThemeButton}
        onCreateTheme={onCreateTheme}
      />
    );
  }
  const noReadyThemeNote = getNoReadyThemeNote(themes, requiredLanguages);
  const listProps = {
    colors,
    themeGroups,
    requiredLanguages,
    draftThemeIds,
    goalThemeIds,
    handleToggleTheme,
    itemTestIdPrefix,
  };
  return (
    <>
      {noReadyThemeNote && (
        <NoReadyTheme
          colors={colors}
          note={noReadyThemeNote}
          onManageThemes={hideCreateThemeButton ? undefined : onCreateTheme}
        />
      )}
      {compact ? (
        <CompactThemeList
          {...listProps}
          themes={themes}
          scrollsWithParent={scrollsWithParent}
        />
      ) : (
        <SpaciousThemeList
          {...listProps}
          hideConfirmButton={hideConfirmButton}
          onConfirmSelection={onConfirmSelection}
          confirmLabel={confirmLabel}
        />
      )}
    </>
  );
}

function NoReadyTheme({
  colors,
  note,
  onManageThemes,
}: {
  colors: ThemeColors;
  note: string;
  onManageThemes?: () => void;
}) {
  return (
    <div
      className="mb-3 rounded-2xl border-2 p-3 text-center"
      style={{
        backgroundColor: colors.background.elevated,
        borderColor: colors.status.warning.DEFAULT,
      }}
      data-testid="theme-selector-none-ready"
    >
      <p className="text-sm" style={{ color: colors.text.DEFAULT }}>
        {note}
      </p>
      {onManageThemes && (
        <button
          type="button"
          onClick={onManageThemes}
          className="mt-2 min-h-10 rounded-xl px-4 py-2 text-sm font-bold transition hover:brightness-110"
          style={{ backgroundColor: colors.cta.DEFAULT, color: "#ffffff" }}
          data-testid="theme-selector-manage"
        >
          Manage Themes
        </button>
      )}
    </div>
  );
}

type EmptyProps = Pick<ThemeSelectorProps, "onCreateTheme"> & {
  colors: ThemeColors;
  compact: boolean;
  emptyMessage?: string;
  hideCreateThemeButton?: boolean;
};
function ThemeSelectorLoading({
  colors,
  compact,
}: Pick<EmptyProps, "colors" | "compact">) {
  return (
    <div
      className={`text-center border-2 rounded-2xl ${compact ? "p-4" : "p-6"}`}
      style={{
        backgroundColor: colors.background.DEFAULT,
        borderColor: colors.primary.dark,
      }}
    >
      <p className="text-sm" style={{ color: colors.text.muted }}>
        Loading themes...
      </p>
    </div>
  );
}

function ThemeSelectorEmpty({
  colors,
  compact,
  emptyMessage = "No themes available yet.",
  hideCreateThemeButton = false,
  onCreateTheme,
}: EmptyProps) {
  return (
    <div
      className={`text-center border-2 rounded-2xl ${compact ? "p-4" : "p-6"}`}
      style={{
        backgroundColor: colors.background.DEFAULT,
        borderColor: colors.primary.dark,
      }}
    >
      <p
        className={`text-sm ${compact ? "mb-3" : "mb-4"}`}
        style={{ color: colors.text.muted }}
      >
        {emptyMessage}
      </p>
      {!hideCreateThemeButton && (
        <button
          onClick={onCreateTheme}
          className={`border-2 rounded-xl py-2 text-sm font-bold uppercase tracking-widest transition hover:brightness-110 ${
            compact ? "px-4" : "w-full"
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

type ThemeListProps = {
  colors: ThemeColors;
  themeGroups: ThemeGroup[];
  requiredLanguages: readonly LearningLanguage[];
  draftThemeIds: Id<"themes">[];
  goalThemeIds: Set<string>;
  handleToggleTheme: (id: Id<"themes">) => void;
  itemTestIdPrefix: string;
};
function CompactThemeList({
  colors,
  themeGroups,
  requiredLanguages,
  draftThemeIds,
  goalThemeIds,
  handleToggleTheme,
  itemTestIdPrefix,
  themes,
  scrollsWithParent = false,
}: ThemeListProps & { themes: ModalTheme[]; scrollsWithParent?: boolean }) {
  const selectedThemes = themes.filter((theme) =>
    draftThemeIds.includes(theme._id),
  );
  return (
    <div>
      <div className={`space-y-2 ${scrollsWithParent ? "" : "max-h-52 overflow-y-auto pr-0.5"}`}>
        {themeGroups.map((group) => (
          <Fragment key={group.contentType}>
            <ThemeGroupHeader
              label={group.label}
              contentType={group.contentType}
              colors={colors}
              dataTestId={`${itemTestIdPrefix}-group-${group.contentType}`}
            />
            {group.themes.map((theme) => {
              const isSelected = draftThemeIds.includes(theme._id);
              const missingNote = getMissingLanguagesNote(theme, requiredLanguages);
              return (
                <button
                  key={theme._id}
                  onClick={() => handleToggleTheme(theme._id)}
                  disabled={missingNote !== null}
                  className="w-full text-left px-4 py-3 rounded-xl border-2 transition hover:brightness-[0.97] flex items-center justify-between disabled:cursor-not-allowed disabled:opacity-55"
                  style={{
                    backgroundColor: isSelected
                      ? `${colors.cta.DEFAULT}1A`
                      : colors.background.DEFAULT,
                    borderColor: isSelected
                      ? colors.cta.DEFAULT
                      : `${colors.text.muted}1A`,
                  }}
                  data-testid={`${itemTestIdPrefix}-${theme._id}`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div
                        className="font-semibold text-sm truncate flex-1 min-w-0"
                        style={{
                          color: isSelected
                            ? colors.cta.dark
                            : colors.text.DEFAULT,
                        }}
                        title={theme.name}
                      >
                        {theme.name}
                      </div>
                      {goalThemeIds.has(theme._id) && <WeeklyGoalThemeMarker />}
                    </div>
                    <div
                      className="text-xs"
                      style={{ color: colors.text.muted }}
                    >
                      {formatThemeItemCount(theme.itemCount, theme.contentType)}
                      {missingNote && ` · ${missingNote}`}
                    </div>
                  </div>
                  {isSelected && (
                    <div
                      className="w-4 h-4 rounded-full flex items-center justify-center"
                      style={{ backgroundColor: colors.cta.DEFAULT }}
                    >
                      <ThemeCheckmark className="w-2.5 h-2.5" />
                    </div>
                  )}
                </button>
              );
            })}
          </Fragment>
        ))}
      </div>
      {selectedThemes.length > 0 && (
        <div
          className="pt-2.5 text-center text-xs"
          style={{ color: colors.text.muted }}
        >
          Selected:{" "}
          <span style={{ color: colors.cta.dark }}>
            {selectedThemes.length === 1
              ? selectedThemes[0].name
              : `${selectedThemes.length} themes`}
          </span>
        </div>
      )}
    </div>
  );
}

function SpaciousThemeList({
  colors,
  themeGroups,
  requiredLanguages,
  draftThemeIds,
  goalThemeIds,
  handleToggleTheme,
  itemTestIdPrefix,
  hideConfirmButton = false,
  onConfirmSelection,
  confirmLabel = "Confirm Themes",
}: ThemeListProps & {
  hideConfirmButton?: boolean;
  onConfirmSelection: ThemeSelectorProps["onConfirmSelection"];
  confirmLabel?: string;
}) {
  // Spacious card list with an optional confirm button (standalone usage).
  return (
    <div className="space-y-3 pb-2">
      {themeGroups.map((group) => (
        <Fragment key={group.contentType}>
          <ThemeGroupHeader
            label={group.label}
            contentType={group.contentType}
            colors={colors}
            dataTestId={`${itemTestIdPrefix}-group-${group.contentType}`}
          />
          {group.themes.map((theme) => {
            const missingNote = getMissingLanguagesNote(theme, requiredLanguages);
            return (
            <button
              key={theme._id}
              onClick={() => handleToggleTheme(theme._id)}
              disabled={missingNote !== null}
              className="w-full text-left p-4 border-2 rounded-2xl transition hover:brightness-[0.97] flex items-center justify-between gap-3 disabled:cursor-not-allowed disabled:opacity-55"
              style={{
                backgroundColor: colors.background.DEFAULT,
                borderColor: draftThemeIds.includes(theme._id)
                  ? colors.cta.DEFAULT
                  : colors.primary.dark,
              }}
              data-testid={`${itemTestIdPrefix}-${theme._id}`}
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
                  {goalThemeIds.has(theme._id) && <WeeklyGoalThemeMarker />}
                </div>
                <div className="text-sm" style={{ color: colors.text.muted }}>
                  {formatThemeItemCount(theme.itemCount, theme.contentType)}
                  {missingNote && ` · ${missingNote}`}
                </div>
              </div>
              <div
                className="w-6 h-6 rounded-full border-2 flex items-center justify-center flex-shrink-0"
                style={{
                  borderColor: draftThemeIds.includes(theme._id)
                    ? colors.cta.DEFAULT
                    : colors.primary.dark,
                  backgroundColor: draftThemeIds.includes(theme._id)
                    ? colors.cta.DEFAULT
                    : "transparent",
                }}
              >
                {draftThemeIds.includes(theme._id) && (
                  <ThemeCheckmark className="w-3.5 h-3.5" />
                )}
              </div>
            </button>
            );
          })}
        </Fragment>
      ))}

      {!hideConfirmButton && (
        <button
          type="button"
          onClick={() => onConfirmSelection(draftThemeIds)}
          disabled={draftThemeIds.length === 0}
          className="w-full rounded-xl py-3 text-sm font-bold uppercase tracking-widest transition disabled:opacity-50 disabled:cursor-not-allowed"
          style={{
            backgroundColor: colors.cta.DEFAULT,
            color: colors.text.DEFAULT,
          }}
          data-testid="theme-selector-confirm"
        >
          {confirmLabel}
        </button>
      )}
    </div>
  );
}
