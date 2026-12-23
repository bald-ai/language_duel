"use client";

import { useAppearanceColors } from "@/app/components/AppearanceProvider";
import type { SessionWordItem } from "@/lib/sessionItems";
import type { SoloSessionState } from "@/lib/soloPracticeRuntime";
import {
  Level0Input,
  Level1Input,
  Level2TypingInput,
  Level2MultipleChoice,
  Level3Input,
} from "@/app/game/levels";
import { getDirectionalCopy } from "../translationDirection";
import { QuestionCard } from "./QuestionCard";

interface SoloQuestionProps {
  session: SoloSessionState;
  currentWord: SessionWordItem;
  hasMultipleThemes: boolean;
  /** Set while the result of the last answer is shown instead of the input. */
  feedback: "correct" | "wrong" | null;
  onCorrect: () => void;
  onIncorrect: () => void;
  onLevel0GotIt: () => void;
  onLevel0NotYet: () => void;
}

/** A word question: the cue, then the input for its level or the last answer's result. */
export function SoloQuestion({
  session,
  currentWord,
  hasMultipleThemes,
  feedback,
  ...answerHandlers
}: SoloQuestionProps) {
  const colors = useAppearanceColors();
  const { questionLevel, translationDirection } = session;
  const { cueText, helperText, expectedAnswer } = getDirectionalCopy(
    currentWord,
    translationDirection
  );

  return (
    <QuestionCard level={questionLevel}>
      {hasMultipleThemes && currentWord.themeName && (
        <div
          className="text-xs uppercase tracking-[0.25em] mb-2 text-center"
          style={{ color: colors.text.muted }}
        >
          {currentWord.themeName}
        </div>
      )}

      {/* Level 0 shows the word itself, so it needs no separate cue. */}
      {questionLevel !== 0 && (
        <div className="text-center mb-6">
          <div className="text-3xl font-bold" style={{ color: colors.text.DEFAULT }}>
            {cueText}
          </div>
          <div
            className="text-xs uppercase tracking-widest mt-2"
            style={{ color: colors.text.muted }}
          >
            {helperText}
          </div>
        </div>
      )}

      {feedback ? (
        <AnswerFeedback
          isCorrect={feedback === "correct"}
          correctAnswer={expectedAnswer}
        />
      ) : (
        <LevelInput
          key={`${session.currentItemIndex}-${session.questionKey}`}
          session={session}
          currentWord={currentWord}
          expectedAnswer={expectedAnswer}
          {...answerHandlers}
        />
      )}
    </QuestionCard>
  );
}

function AnswerFeedback({
  isCorrect,
  correctAnswer,
}: {
  isCorrect: boolean;
  correctAnswer: string;
}) {
  const colors = useAppearanceColors();
  const status = isCorrect ? colors.status.success : colors.status.danger;
  return (
    <div
      className="text-center py-4 mb-4 rounded-2xl border-2"
      style={{
        borderColor: status.DEFAULT,
        backgroundColor: `${status.DEFAULT}26`,
        color: status.light,
      }}
    >
      <div className="text-2xl font-bold mb-2">{isCorrect ? "Correct" : "Wrong"}</div>
      {!isCorrect && (
        <div className="text-base" style={{ color: colors.text.DEFAULT }}>
          Answer: <span className="font-bold">{correctAnswer}</span>
        </div>
      )}
    </div>
  );
}

type LevelInputProps = Omit<SoloQuestionProps, "hasMultipleThemes" | "feedback"> & {
  expectedAnswer: string;
};

/** Picks the input for the question's level, direction and level-2 mode. */
function LevelInput({
  session: { questionLevel, translationDirection, level2Mode },
  currentWord,
  expectedAnswer,
  onCorrect,
  onIncorrect,
  onLevel0GotIt,
  onLevel0NotYet,
}: LevelInputProps) {
  if (questionLevel === 0) {
    return (
      <Level0Input
        word={currentWord.word}
        answer={currentWord.answer}
        onGotIt={onLevel0GotIt}
        onNotYet={onLevel0NotYet}
        dataTestIdBase="solo-practice-level0"
      />
    );
  }

  const checkedInputProps = {
    answer: expectedAnswer,
    onCorrect,
    onWrong: onIncorrect,
    onSkip: onIncorrect,
  };

  if (questionLevel === 1) {
    return translationDirection === "forward" ? (
      <Level1Input
        answer={expectedAnswer}
        onCorrect={onCorrect}
        onSkip={onIncorrect}
        dataTestIdBase="solo-practice-level1"
      />
    ) : (
      <Level2TypingInput {...checkedInputProps} dataTestIdBase="solo-practice-level1-reverse" />
    );
  }

  if (questionLevel === 3) {
    return <Level3Input {...checkedInputProps} dataTestIdBase="solo-practice-level3" />;
  }

  return level2Mode === "typing" ? (
    <Level2TypingInput {...checkedInputProps} dataTestIdBase="solo-practice-level2-typing" />
  ) : (
    <Level2MultipleChoice
      {...checkedInputProps}
      wrongAnswers={currentWord.wrongAnswers}
      dataTestIdBase="solo-practice-level2-mc"
    />
  );
}
