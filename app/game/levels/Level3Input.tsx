"use client";

import { TypedAnswerForm } from "./components/TypedAnswerForm";
import type { CheckedLevelProps } from "./types";

/** Level 3 - free typing with no help. */
export function Level3Input(props: CheckedLevelProps) {
  return <TypedAnswerForm {...props} />;
}
