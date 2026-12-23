"use client";

import { useRouter } from "next/navigation";
import { ThemedPage } from "@/app/components/ThemedPage";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { BackIconButton } from "@/app/components/BackIconButton";
import { RepetitionBoard } from "./components/RepetitionBoard";

export default function RepetitionPage() {
  const colors = useAppearanceColors();
  const router = useRouter();
  return (
    <ThemedPage className="px-4 py-6">
      <main className="relative z-10 mx-auto w-full max-w-[34rem] space-y-6">
        <header className="relative">
          <BackIconButton onClick={() => router.push("/")} dataTestId="repetition-back" className="absolute left-0 top-0" />
          <div className="text-center">
            <p className="text-xs font-black uppercase tracking-[0.24em]" style={{ color: colors.text.muted }}>
              Practice
            </p>
            <h1 className="mt-1 text-3xl font-black uppercase tracking-wide" style={{ color: colors.text.DEFAULT }}>
              Spaced Repetition
            </h1>
            <p className="mt-2 text-sm" style={{ color: colors.text.muted }}>
              Review completed goals when they become ready.
            </p>
          </div>
        </header>

        <RepetitionBoard />
      </main>
    </ThemedPage>
  );
}
