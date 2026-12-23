/** Shared types for the solo study level inputs. */

interface LevelProps {
  answer: string;
  onSkip: () => void;
  dataTestIdBase?: string;
}

/** Levels that check one submitted answer. */
export interface CheckedLevelProps extends LevelProps {
  onCorrect: (submittedAnswer: string) => void;
  onWrong: (submittedAnswer: string) => void;
}

export interface Level0Props {
  word: string;
  answer: string;
  onGotIt: () => void;
  onNotYet: () => void;
  dataTestIdBase?: string;
}

export interface Level1Props extends LevelProps {
  onCorrect: (submittedAnswer: string) => void;
}

export interface Level2MultipleChoiceProps extends CheckedLevelProps {
  wrongAnswers: string[];
}
