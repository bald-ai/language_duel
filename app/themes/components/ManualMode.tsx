"use client";

import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { LimitedTextField } from "./LimitedTextField";
import { getThemeActionButtonStyle, getThemeOutlineButtonStyle } from "./themeStyles";
import { wordEditorActionButtonClassName, wordEditorOutlineButtonClassName } from "./wordEditorStyles";

interface ManualModeProps {
  manualValue: string;
  manualMaxLength: number;
  onManualValueChange: (value: string) => void;
  onSaveManual: () => void;
  onBack: () => void;
}

export function ManualMode({
  manualValue,
  manualMaxLength,
  onManualValueChange,
  onSaveManual,
  onBack,
}: ManualModeProps) {
  const colors = useAppearanceColors();

  return (
    <>
      <div className="mb-4">
        <LimitedTextField
          label="Enter new value:"
          value={manualValue}
          onChange={onManualValueChange}
          maxLength={manualMaxLength}
          size="lg"
          autoFocus
          dataTestId="word-editor-manual-input"
        />
      </div>

      <div className="flex gap-3">
        <button
          onClick={onSaveManual}
          disabled={!manualValue.trim()}
          className={wordEditorActionButtonClassName}
          style={getThemeActionButtonStyle("primary", colors)}
          data-testid="word-editor-save-manual"
        >
          Save
        </button>
        <button
          onClick={onBack}
          className={wordEditorOutlineButtonClassName}
          style={getThemeOutlineButtonStyle(colors)}
          data-testid="word-editor-cancel"
        >
          Cancel
        </button>
      </div>
    </>
  );
}
