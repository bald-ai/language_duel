"use client";

import type { ReactNode } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";

interface SettingsSectionProps {
  title: string;
  description: string;
  /** Layout of the options, e.g. "grid gap-2". */
  className?: string;
  children: ReactNode;
}

/** Card with a titled header around one group of settings. */
export function SettingsSection({ title, description, className = "", children }: SettingsSectionProps) {
  const colors = useAppearanceColors();
  return (
    <section
      className="rounded-2xl border-2 overflow-hidden"
      style={{
        backgroundColor: colors.background.elevated,
        borderColor: colors.primary.dark,
      }}
    >
      <div className="px-4 py-3 border-b-2" style={{ borderColor: colors.primary.dark }}>
        <h2
          className="text-lg font-bold uppercase tracking-wide"
          style={{ color: colors.text.DEFAULT }}
        >
          {title}
        </h2>
        <p className="text-xs mt-1" style={{ color: colors.text.muted }}>
          {description}
        </p>
      </div>
      <div className={`p-4 ${className}`}>{children}</div>
    </section>
  );
}
