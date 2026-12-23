"use client";

import type { ReactNode } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { ThemeActionDock } from "./ThemeActionDock";
import { ThemeDetailHeader, type ThemeDetailHeaderProps } from "./ThemeDetailHeader";
import { getThemeModalPanelStyle } from "./themeStyles";

/** Theme details the editor shows, for a stored theme as well as for a draft. */
export interface EditableTheme {
  name: string;
  visibility: "private" | "shared";
  friendsCanEdit?: boolean;
  ownerNickname?: string;
  ownerDiscriminator?: number;
  isOwner: boolean;
  canEdit: boolean;
}

interface ThemeDetailFrameProps
  extends Omit<ThemeDetailHeaderProps, keyof EditableTheme | "themeName" | "ownerDisplay"> {
  theme: EditableTheme;
  isSaving?: boolean;
  isSaveDisabled: boolean;
  hasIssues: boolean;
  onSave: () => void;
  onCancel: () => void;
  children: ReactNode;
}

/** Props the word and sentence editors pass straight on to the frame. */
export type ThemeEditorProps = Omit<
  ThemeDetailFrameProps,
  "theme" | "contentType" | "onOpenAddItem" | "isSaveDisabled" | "hasIssues" | "children"
>;

/** Theme editor layout: header with the theme settings, scrolling item cards, save and cancel. */
export function ThemeDetailFrame({
  theme,
  isSaving = false,
  isSaveDisabled,
  hasIssues,
  onSave,
  onCancel,
  children,
  ...headerProps
}: ThemeDetailFrameProps) {
  const colors = useAppearanceColors();

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col">
      <ThemeDetailHeader
        {...headerProps}
        themeName={theme.name}
        isOwner={theme.isOwner}
        canEdit={theme.canEdit}
        ownerDisplay={
          theme.ownerNickname && theme.ownerDiscriminator
            ? `${theme.ownerNickname}#${theme.ownerDiscriminator}`
            : null
        }
        visibility={theme.visibility}
        friendsCanEdit={theme.friendsCanEdit}
      />

      <div
        className="flex-1 min-h-0 rounded-3xl border-2 p-4 overflow-y-auto backdrop-blur-sm animate-slide-up delay-100"
        style={getThemeModalPanelStyle(colors)}
      >
        {children}
      </div>

      <ThemeActionDock
        canEdit={theme.canEdit}
        isSaving={isSaving}
        isSaveDisabled={isSaveDisabled || isSaving}
        hasThemeIssues={hasIssues}
        onSave={onSave}
        onCancel={onCancel}
      />
    </div>
  );
}
