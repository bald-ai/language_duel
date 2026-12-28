import type { CSSProperties } from "react";
import type { ThemeColors } from "@/lib/appearance";
import { CheckmarkIcon } from "./CheckmarkIcon";

/** Pieces shared by the wizards that create a duel. */

export function translucent(color: string, percentage: number) {
  return `color-mix(in srgb, ${color} ${percentage}%, transparent)`;
}

export function BackIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M15 18l-6-6 6-6"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6 6l12 12M18 6L6 18"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The numbered dots that show where a duel-creation wizard is. */
export function WizardProgress<TStep extends string>({
  steps,
  activeStep,
  labels,
  colors,
}: {
  steps: readonly TStep[];
  activeStep: TStep;
  labels: Record<TStep, string>;
  colors: ThemeColors;
}) {
  const activeIndex = steps.indexOf(activeStep);

  return (
    <div
      className="grid items-start"
      style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
      aria-label="Duel creation progress"
    >
      {steps.map((step, index) => {
        const isDone = index < activeIndex;
        const isActive = index === activeIndex;
        const lineBeforeColor =
          index <= activeIndex ? colors.primary.DEFAULT : translucent(colors.primary.DEFAULT, 24);
        const lineAfterColor =
          index < activeIndex ? colors.primary.DEFAULT : translucent(colors.primary.DEFAULT, 24);
        const dotStyle = progressDotStyle(colors, isDone, isActive);

        return (
          <div
            key={step}
            className="relative grid min-w-0 justify-items-center gap-1.5 text-center"
            aria-current={isActive ? "step" : undefined}
          >
            {index > 0 && (
              <span
                className="absolute left-0 top-[13px] h-0.5 w-1/2"
                style={{ backgroundColor: lineBeforeColor }}
                aria-hidden="true"
              />
            )}
            {index < steps.length - 1 && (
              <span
                className="absolute right-0 top-[13px] h-0.5 w-1/2"
                style={{ backgroundColor: lineAfterColor }}
                aria-hidden="true"
              />
            )}
            <span
              className="relative z-10 grid h-7 w-7 place-items-center rounded-full border-2 text-xs font-black"
              style={dotStyle}
            >
              {isDone ? <CheckmarkIcon /> : index + 1}
            </span>
            <span
              className="max-w-full text-[10px] font-black uppercase leading-tight tracking-[0.04em]"
              style={{ color: isActive ? colors.primary.dark : colors.text.muted }}
            >
              {labels[step]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function progressDotStyle(colors: ThemeColors, isDone: boolean, isActive: boolean): CSSProperties {
  return isDone
          ? {
              backgroundColor: colors.primary.DEFAULT,
              borderColor: colors.primary.DEFAULT,
              color: "#ffffff",
            }
          : isActive
          ? {
              backgroundColor: colors.cta.DEFAULT,
              borderColor: colors.cta.DEFAULT,
              color: "#ffffff",
              boxShadow: `0 0 0 4px ${translucent(colors.cta.DEFAULT, 16)}`,
            }
          : {
              backgroundColor: colors.background.elevated,
              borderColor: translucent(colors.primary.DEFAULT, 35),
              color: colors.text.muted,
              boxShadow: "0 0 0 4px rgba(255, 255, 255, 0.9)",
            };
}
