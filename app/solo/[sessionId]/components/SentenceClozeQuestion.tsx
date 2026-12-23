"use client";

import type { CSSProperties } from "react";
import type { ThemeColors } from "@/lib/appearance";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAppearanceColors } from "@/app/components/AppearanceProvider";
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
import type { SessionSentenceItem } from "@/lib/sessionItems";
import type { SoloQuestionLevel } from "@/lib/soloPracticeRuntime";
import { QuestionCard } from "./QuestionCard";

interface SentenceClozeQuestionProps {
  level: SoloQuestionLevel;
  currentSentence: SessionSentenceItem;
  hasMultipleThemes: boolean;
  onCorrect: () => void;
  onIncorrect: () => void;
  isTTSPlaying: boolean;
  isTTSDisabled: boolean;
  onPlayTTS: () => void;
}

export function SentenceClozeQuestion({
  level,
  currentSentence,
  hasMultipleThemes,
  onCorrect,
  onIncorrect,
  isTTSPlaying,
  isTTSDisabled,
  onPlayTTS,
}: SentenceClozeQuestionProps) {
  const colors = useAppearanceColors();
  const cloze = useMemo(
    () => buildSoloSentenceCloze(currentSentence, level),
    [currentSentence, level]
  );
  const [filledBlanks, setFilledBlanks] = useState<SoloSentencePlacement[]>([]);
  const [wrongChipId, setWrongChipId] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);

  // Level 0 shows the whole sentence and the learner rates themselves, like word level 0.
  const isRecognition = level === 0;
  const usedChipIds = useMemo(
    () => new Set(filledBlanks.map((entry) => entry.chip.id)),
    [filledBlanks]
  );
  const nextBlankPosition = cloze.blankPositions[filledBlanks.length] ?? null;

  const [selectedChipIndex, setSelectedChipIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const placeChip = useCallback(
    (chip: SoloSentenceBankChip) => {
      if (isLocked || usedChipIds.has(chip.id) || nextBlankPosition === null) return;

      const placement = evaluateSoloSentencePlacement({
        spanishSentence: currentSentence.spanishSentence,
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
      currentSentence.spanishSentence,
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

  return (
    <QuestionCard level={level} dataTestId="solo-practice-sentence">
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
    </QuestionCard>
  );
}

function SentenceRecognition({ currentSentence, onCorrect, onIncorrect, isTTSPlaying, isTTSDisabled, onPlayTTS }:
  Pick<SentenceClozeQuestionProps, "currentSentence" | "onCorrect" | "onIncorrect" | "isTTSPlaying" | "isTTSDisabled" | "onPlayTTS">) {
  const colors = useAppearanceColors();
  const [hasAnswered, setHasAnswered] = useState(false);
  const listenDisabled = isTTSDisabled || isTTSPlaying;

  // The next question only appears after a short delay; a second click must not count.
  const answerOnce = (onAnswer: () => void) => () => {
    if (hasAnswered) return;
    setHasAnswered(true);
    onAnswer();
  };

  return (
    <>
      <Level0Input
        word={currentSentence.englishPrompt}
        answer={currentSentence.spanishSentence}
        onGotIt={answerOnce(onCorrect)}
        onNotYet={answerOnce(onIncorrect)}
        dataTestIdBase="solo-practice-sentence-level0"
      />
      {currentSentence.ttsStorageId && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={onPlayTTS}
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
