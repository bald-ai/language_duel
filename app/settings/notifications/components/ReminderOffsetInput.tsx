"use client";

import { useState } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { WEEKLY_GOAL_REMINDER_MAX_OFFSET_MINUTES } from "@/lib/notificationPreferences";

type ReminderOffsetInputProps = {
  label: string;
  valueMinutes: number;
  disabled: boolean;
  onChange: (minutes: number) => void;
  "data-testid"?: string;
};

export function ReminderOffsetInput({
  label,
  valueMinutes,
  disabled,
  onChange,
  "data-testid": testId,
}: ReminderOffsetInputProps) {
  const colors = useAppearanceColors();
  const [unit, setUnit] = useState<"minutes" | "hours">(
    valueMinutes >= 60 && valueMinutes % 60 === 0 ? "hours" : "minutes"
  );

  // Every keystroke is saved, and the saved value comes back from the server a moment
  // later. Until the field is left, show what was typed so quick typing is not mixed
  // with the old number.
  const [typedValue, setTypedValue] = useState<string | null>(null);

  const minutesPerUnit = unit === "hours" ? 60 : 1;

  const handleValueChange = (newValue: string) => {
    setTypedValue(newValue);
    onChange((Number(newValue) || 1) * minutesPerUnit);
  };

  return (
    <div
      className="flex items-center justify-between py-2"
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <span className="text-xs" style={{ color: colors.text.muted }}>
        {label}
      </span>
      <div className="flex items-center gap-2">
        <input
          type="number"
          min={1}
          max={WEEKLY_GOAL_REMINDER_MAX_OFFSET_MINUTES / minutesPerUnit}
          value={typedValue ?? valueMinutes / minutesPerUnit}
          disabled={disabled}
          onChange={(e) => handleValueChange(e.target.value)}
          onBlur={() => setTypedValue(null)}
          data-testid={testId}
          className="w-16 px-2 py-1 text-sm text-right rounded border-2"
          style={{
            backgroundColor: colors.background.DEFAULT,
            borderColor: colors.primary.dark,
            color: colors.text.DEFAULT,
          }}
        />
        <select
          value={unit}
          disabled={disabled}
          onChange={(e) => {
            setTypedValue(null);
            setUnit(e.target.value as "minutes" | "hours");
          }}
          className="px-2 py-1 text-sm rounded border-2"
          style={{
            backgroundColor: colors.background.DEFAULT,
            borderColor: colors.primary.dark,
            color: colors.text.DEFAULT,
          }}
        >
          <option value="minutes">min</option>
          <option value="hours">hrs</option>
        </select>
      </div>
    </div>
  );
}
