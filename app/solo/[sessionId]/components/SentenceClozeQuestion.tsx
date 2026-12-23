"use client";

import type { CSSProperties } from "react";
import type { ThemeColors } from "@/lib/appearance";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import { cssVarColors as cssColors } from "@/app/components/themeCssVars";
import {
  buildSoloSentenceCloze,
  evaluateSoloSentencePlacement,
  type SoloSentencePlacement,
  type SoloSentenceBankChip,
} from "@/lib/soloSentenceRuntime";
import {
  formatSentenceTileForDisplay,
  getSentenceTilePoolFontSizeClass,
} from "@/lib/sentenceGameplay/displayTile";
import { getListenButtonStyle } from "@/lib/sentenceGameplay/listenButton";
import { useSentenceClozeKeyboard } from "../hooks/useSentenceClozeKeyboard";
import { Level0Input } from "@/app/game/levels";
import { SpeakerIcon } from "@/app/components/icons";
import type { LearningLanguage } from "@/lib/languages";
import type { SessionSentenceItem } from "@/lib/sessionItems";
import type { SoloSessionState } from "@/lib/soloPracticeRuntime";

const LEVEL_0_GREY = "#9CA3AF";
const LEVEL_0_GREY_DARK = "#6B7280";

const levelBadgeStyles: Record<0 | 1 | 2 | 3, { color: string; borderColor: string; backgroundColor: string }> = {
  0: {
    color: LEVEL_0_GREY,
    borderColor: LEVEL_0_GREY_DARK,
    backgroundColor: `${LEVEL_0_GREY_DARK}26`,
  },
  1: {
    color: cssColors.status.success.DEFAULT,
    borderColor: cssColors.status.success.DEFAULT,
    backgroundColor: `${cssColors.status.success.DEFAULT}26`,
  },
  2: {
    color: cssColors.status.warning.DEFAULT,
    borderColor: cssColors.status.warning.DEFAULT,
    backgroundColor: `${cssColors.status.warning.DEFAULT}26`,
  },
  3: {
    color: cssColors.status.danger.DEFAULT,
    borderColor: cssColors.status.danger.DEFAULT,
    backgroundColor: `${cssColors.status.danger.DEFAULT}26`,
  },
};

interface SentenceClozeQuestionProps {
  session: SoloSessionState;
  currentSentence: SessionSentenceItem;
  language: LearningLanguage;
  hasMultipleThemes: boolean;
  onCorrect: () => void;
  onIncorrect: () => void;
  isTTSPlaying: boolean;
  isTTSDisabled: boolean;
  onPlayTTS: () => void;
}

export function SentenceClozeQuestion({
  session,
  currentSentence,
  language,
  hasMultipleThemes,
  onCorrect,
  onIncorrect,
  isTTSPlaying,
  isTTSDisabled,
  onPlayTTS,
}: SentenceClozeQuestionProps) {
  const colors = useAppearanceColors();
  const cloze = useMemo(
    () => buildSoloSentenceCloze(currentSentence, session.questionLevel, language),
    [currentSentence, language, session.questionLevel]
  );
  const [filledBlanks, setFilledBlanks] = useState<SoloSentencePlacement[]>([]);
  const [wrongChipId, setWrongChipId] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);

  // Level 0 is a recognition rung, identical in role to word Level 0: the whole
  // sentence is shown and the learner self-assesses with "Got it / Not yet".
  // "Got it" counts as correct (climbs to the first build rung); "Not yet" as
  // incorrect (stays put). One-shot locked so the auto-advance delay can't be
  // double-clicked into a double answer.
  const isRecognition = session.questionLevel === 0;
  const usedChipIds = useMemo(
    () => new Set(filledBlanks.map((entry) => entry.chip.id)),
    [filledBlanks]
  );
  const nextBlankPosition = cloze.blankPositions[filledBlanks.length] ?? null;

  // Keyboard navigation over the bank, mirroring the word levels: arrows move a
  // highlighted selection across the still-available chips and Enter places the
  // selected chip into the next blank. Selection starts on the first chip.
  const [selectedChipIndex, setSelectedChipIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const placeChip = useCallback(
    (chip: SoloSentenceBankChip) => {
      if (isLocked || usedChipIds.has(chip.id) || nextBlankPosition === null) return;

      const placement = evaluateSoloSentencePlacement({
        targetSentence: currentSentence.targetSentence,
        cloze, filledBlanks, blankPosition: nextBlankPosition, chip,
      });
      if (!placement.correct) {
        setWrongChipId(chip.id);
        setIsLocked(true);
        onIncorrect();
        return;
      }
      setFilledBlanks(placement.filledBlanks);

      // Move the keyboard highlight onto the next still-available chip so the
      // learner can keep building with Enter alone.
      const newUsed = new Set(usedChipIds);
      newUsed.add(chip.id);
      const nextAvailable = cloze.bank.findIndex((candidate) => !newUsed.has(candidate.id));
      setSelectedChipIndex(nextAvailable === -1 ? 0 : nextAvailable);

      if (placement.complete) {
        setIsLocked(true);
        onCorrect();
      }
    },
    [
      isLocked,
      usedChipIds,
      nextBlankPosition,
      cloze,
      filledBlanks,
      currentSentence.targetSentence,
      onIncorrect,
      onCorrect,
    ]
  );

  useSentenceClozeKeyboard({
    disabled: isRecognition || isLocked,
    bank: cloze.bank,
    usedChipIds,
    selectedChipIndex,
    setSelectedChipIndex,
    placeChip,
  });

  // Focus the cloze container on mount so keyboard navigation works immediately.
  useEffect(() => {
    if (!isRecognition) containerRef.current?.focus();
  }, [isRecognition]);

  const filledByPosition = new Map(
    filledBlanks.map((entry) => [entry.blankPosition, entry.chip])
  );

  const baseCardStyle = {
    backgroundColor: colors.background.elevated,
    borderColor: colors.primary.dark,
    boxShadow: `0 18px 45px ${colors.primary.glow}`,
  };

  return (
    <section
      className="w-full rounded-3xl border-2 p-6 backdrop-blur-sm animate-slide-up delay-300"
      style={baseCardStyle}
      data-testid="solo-practice-sentence"
    >
      <div className="flex justify-center mb-4">
        <span
          className="inline-block px-3 py-1 rounded-full border-2 text-xs font-bold uppercase tracking-widest"
          style={levelBadgeStyles[session.questionLevel]}
          data-testid="solo-practice-sentence-level"
        >
          Level {session.questionLevel}
        </span>
      </div>

      {hasMultipleThemes && currentSentence.themeName ? (
        <div
          className="text-xs uppercase tracking-[0.25em] mb-3 text-center"
          style={{ color: colors.text.muted }}
        >
          {currentSentence.themeName}
        </div>
      ) : null}

      {isRecognition ? (
        <SentenceRecognition currentSentence={currentSentence} onCorrect={onCorrect} onIncorrect={onIncorrect}
          isTTSPlaying={isTTSPlaying} isTTSDisabled={isTTSDisabled} onPlayTTS={onPlayTTS} />
      ) : (
        <div ref={containerRef} tabIndex={0} className="outline-none">
          <div className="text-center mb-5">
            <div
              className="text-2xl sm:text-3xl font-bold leading-tight"
              style={{ color: colors.text.DEFAULT }}
              data-testid="solo-practice-sentence-cue"
            >
              {currentSentence.englishPrompt}
            </div>
          </div>

          <div
            className="rounded-2xl border-2 p-4"
            style={{
              backgroundColor: colors.background.DEFAULT,
              borderColor: colors.primary.dark,
            }}
          >
            <div className="flex flex-wrap items-center justify-center gap-2">
              {cloze.tokens.map((token) => {
                if (!token.isBlank) {
                  return (
                    <span
                      key={`token-${token.tokenIndex}`}
                      className="min-h-11 rounded-xl border-2 px-3 py-2 text-base font-semibold"
                      style={{
                        backgroundColor: colors.background.elevated,
                        borderColor: colors.primary.dark,
                        color: colors.text.DEFAULT,
                      }}
                    >
                      {formatSentenceTileForDisplay(token.text)}
                    </span>
                  );
                }

                const filledChip = filledByPosition.get(token.tokenIndex);
                // Highlighter look (from the mock): empty blanks are plain white
                // slots; a blank turns into a solid green "marker" block once
                // filled.
                return (
                  <span
                    key={`blank-${token.tokenIndex}`}
                    className="inline-flex min-h-11 min-w-[5.25rem] items-center justify-center rounded-xl border-2 px-3 py-2 text-base font-bold transition"
                    style={
                      filledChip
                        ? {
                            backgroundColor: colors.status.success.DEFAULT,
                            borderColor: "transparent",
                            color: "#ffffff",
                            boxShadow: `inset 0 -3px 0 ${colors.status.success.dark}`,
                          }
                        : {
                            backgroundColor: "#ffffff",
                            borderColor: colors.primary.dark,
                            color: colors.text.muted,
                          }
                    }
                    data-testid={`solo-practice-sentence-blank-${token.tokenIndex}`}
                  >
                    {filledChip ? formatSentenceTileForDisplay(filledChip.text) : ""}
                  </span>
                );
              })}
            </div>
          </div>

          <SentenceChipBank bank={cloze.bank} usedChipIds={usedChipIds} wrongChipId={wrongChipId}
            selectedChipIndex={selectedChipIndex} isLocked={isLocked} placeChip={placeChip} />

          {/* Navigation hint, matching the word levels. */}
          <div className="mt-4 text-center text-xs" style={{ color: colors.text.muted }}>
            Arrow keys to navigate, Enter to place
          </div>
        </div>
      )}

    </section>
  );
}

function SentenceRecognition({ currentSentence, onCorrect, onIncorrect, isTTSPlaying, isTTSDisabled, onPlayTTS }:
  Pick<SentenceClozeQuestionProps, "currentSentence" | "onCorrect" | "onIncorrect" | "isTTSPlaying" | "isTTSDisabled" | "onPlayTTS">) {
  const colors = useAppearanceColors();
  const [recognitionLocked, setRecognitionLocked] = useState(false);
  const showRecognitionListen = !!currentSentence.ttsStorageId;
  const listenDisabled = isTTSDisabled || isTTSPlaying;

  const handleRecognitionGotIt = () => {
    if (recognitionLocked) return;
    setRecognitionLocked(true);
    onCorrect();
  };
  const handleRecognitionNotYet = () => {
    if (recognitionLocked) return;
    setRecognitionLocked(true);
    onIncorrect();
  };

  return (
    <>
      <Level0Input
        word={currentSentence.englishPrompt}
        answer={currentSentence.targetSentence}
        onGotIt={handleRecognitionGotIt}
        onNotYet={handleRecognitionNotYet}
        dataTestIdBase="solo-practice-sentence-level0"
      />
      {showRecognitionListen && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={listenDisabled ? undefined : onPlayTTS}
            disabled={listenDisabled}
            className="inline-flex items-center gap-2 rounded-xl border-2 px-5 py-2 text-sm font-bold shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
            style={getListenButtonStyle(colors, isTTSPlaying)}
            data-testid="solo-practice-sentence-listen"
          >
            <SpeakerIcon className="h-4 w-4" />
            <span>{isTTSPlaying ? "Playing..." : "Listen"}</span>
          </button>
        </div>
      )}
    </>
  );
}

function SentenceChipBank({ bank, usedChipIds, wrongChipId, selectedChipIndex, isLocked, placeChip }: {
  bank: SoloSentenceBankChip[];
  usedChipIds: ReadonlySet<string>;
  wrongChipId: string | null;
  selectedChipIndex: number;
  isLocked: boolean;
  placeChip: (chip: SoloSentenceBankChip) => void;
}) {
  const colors = useAppearanceColors();
  const bankFontSizeClass = getSentenceTilePoolFontSizeClass(bank.map((chip) => chip.text));
  return (
    <>
      <div className="mt-5 grid grid-cols-2 gap-3" data-testid="solo-practice-sentence-bank">
        {bank.map((chip, chipIndex) => {
          const isUsed = usedChipIds.has(chip.id);
          const isWrong = wrongChipId === chip.id;
          const isSelected = !isUsed && !isWrong && selectedChipIndex === chipIndex;
          const disabled = isUsed || isLocked;
          return (
            <button
              key={chip.id}
              type="button"
              tabIndex={-1}
              onClick={() => placeChip(chip)}
              disabled={disabled}
              className={`min-h-[4.5rem] rounded-2xl border-2 px-3 py-2 font-bold transition active:scale-[0.98] ${bankFontSizeClass} ${
                isWrong ? "solo-sentence-chip-wrong" : ""
              }`}
              style={getSentenceChipStyle(colors, isUsed, isWrong, isSelected, disabled)}
              data-testid={`solo-practice-sentence-chip-${chip.tokenIndex}`}
            >
              <span className="block leading-tight">
                {formatSentenceTileForDisplay(chip.text)}
              </span>
              {chip.meaning && (
                <span
                  className="mt-1 block text-[11px] font-semibold leading-tight"
                  style={{ color: colors.text.muted }}
                  data-testid={`solo-practice-sentence-chip-${chip.tokenIndex}-meaning`}
                >
                  {chip.meaning}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <style jsx>{`
        .solo-sentence-chip-wrong {
          animation: soloSentenceChipWrong 420ms ease-in-out both;
        }

        @keyframes soloSentenceChipWrong {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          40% { transform: translateX(6px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(4px); }
        }
      `}</style>
    </>
  );
}

function getSentenceChipBorderColor(colors: ThemeColors, isUsed: boolean, isWrong: boolean, isSelected: boolean) {
  if (isWrong) return colors.status.danger.DEFAULT;
  if (isUsed) return colors.status.success.DEFAULT;
  return isSelected ? colors.secondary.DEFAULT : colors.primary.dark;
}

function getSentenceChipStyle(colors: ThemeColors, isUsed: boolean, isWrong: boolean, isSelected: boolean, disabled: boolean): CSSProperties {
  return {
    backgroundColor: isUsed
      ? `${colors.status.success.DEFAULT}26`
      : isSelected ? `${colors.secondary.DEFAULT}26` : colors.background.DEFAULT,
    borderColor: getSentenceChipBorderColor(colors, isUsed, isWrong, isSelected),
    color: isUsed ? colors.status.success.light : colors.text.DEFAULT,
    opacity: isUsed ? 0.65 : 1,
    boxShadow: isSelected ? `0 0 0 3px ${colors.secondary.DEFAULT}40` : undefined,
    cursor: disabled ? "not-allowed" : "pointer",
  };
}
