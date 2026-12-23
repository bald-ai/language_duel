"use client";

import { useAppearanceColors } from "@/app/components/AppearanceProvider";

interface LimitedTextFieldProps {
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  /** Shows a text area of this many rows instead of a single line. */
  rows?: number;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  onEnter?: () => void;
  size?: "sm" | "base" | "lg";
  dataTestId: string;
}

const sizeClassNames = { sm: "p-3 text-sm", base: "p-4", lg: "p-4 text-lg" };

/** Text input that stops at `maxLength` and counts the characters used. */
export function LimitedTextField({
  value,
  onChange,
  maxLength,
  rows,
  label,
  placeholder,
  disabled,
  autoFocus,
  onEnter,
  size = "base",
  dataTestId,
}: LimitedTextFieldProps) {
  const colors = useAppearanceColors();
  const fieldProps = {
    value,
    onChange: (event: { target: { value: string } }) => {
      if (event.target.value.length <= maxLength) onChange(event.target.value);
    },
    maxLength,
    placeholder,
    disabled,
    autoFocus,
    className: `w-full border-2 rounded-xl focus:outline-none resize-none placeholder:opacity-60 ${sizeClassNames[size]}`,
    style: {
      backgroundColor: colors.background.DEFAULT,
      borderColor: colors.primary.dark,
      color: colors.text.DEFAULT,
    },
    "data-testid": dataTestId,
  };

  return (
    <label className="block">
      {label && (
        <span className="block text-sm mb-2" style={{ color: colors.text.muted }}>
          {label}
        </span>
      )}
      {rows ? (
        <textarea {...fieldProps} rows={rows} />
      ) : (
        <input
          {...fieldProps}
          type="text"
          onKeyDown={(event) => {
            if (event.key === "Enter") onEnter?.();
          }}
        />
      )}
      <span className="block text-xs mt-1 text-right" style={{ color: colors.text.muted }}>
        {value.length}/{maxLength}
      </span>
    </label>
  );
}
