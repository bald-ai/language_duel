/**
 * String utility functions for text normalization.
 */

/**
 * Notes a stored answer can end with. `(Irr)` flags an irregular verb. `(m)` /
 * `(f)` give the gender of a French noun whose article is elided: "l'eau" alone
 * hides whether the noun is masculine or feminine.
 */
const ANSWER_MARKER_PATTERN = /\s*\((irr|m|f)\)$/i;

export type AnswerMarker = "irr" | "m" | "f";

export const getAnswerMarker = (answer: string): AnswerMarker | null => {
  const match = answer.trim().match(ANSWER_MARKER_PATTERN);
  return match ? (match[1].toLowerCase() as AnswerMarker) : null;
};

/** The answer as it is spoken, typed and compared: without its marker. */
export const stripAnswerMarker = (answer: string): string =>
  answer.trim().replace(ANSWER_MARKER_PATTERN, "").trim();

/**
 * The answer as it is shown once revealed. The gender of an elided noun stays
 * ("l'eau (f)"); it must never show on an open question, where it would give
 * the correct option away.
 */
export const formatRevealedAnswer = (answer: string): string => {
  const marker = getAnswerMarker(answer);
  const cleanAnswer = stripAnswerMarker(answer);
  return marker === "m" || marker === "f" ? `${cleanAnswer} (${marker})` : cleanAnswer;
};

const APOSTROPHES = /[’‘ʼ`´]/g;

/** Curly apostrophes from keyboards and generated text become the plain one. */
export const normalizeApostrophes = (value: string): string => value.replace(APOSTROPHES, "'");

/**
 * Characters the learner fills in. Digits, spaces, apostrophes and hyphens are
 * shown for free, so "l'eau" is typed as l-e-a-u.
 */
export const isAnswerLetter = (char: string): boolean => /\p{L}/u.test(char);

/** Uppercase for one letter tile. "ß" has no one-letter capital, so it stays. */
export const upperCaseLetter = (letter: string): string => {
  const upper = letter.toUpperCase();
  return upper.length === letter.length ? upper : letter;
};

/**
 * Indices of the letters in an answer (without its marker). These are the
 * positions a learner can reveal one letter at a time.
 */
export const revealablePositions = (answer: string): number[] =>
  stripAnswerMarker(answer)
    .split("")
    .map((char, idx) => (isAnswerLetter(char) ? idx : -1))
    .filter((idx) => idx !== -1);

/** Letters that keyboards without them spell with two: Straße/Strasse, œuf/oeuf. */
const LETTER_EXPANSIONS: Record<string, string> = { ß: "ss", œ: "oe", æ: "ae" };

/** Removes accents, lowercases, trims, collapses whitespace and spells out ligatures. */
const normalizeSpelling = (str: string): string =>
  normalizeApostrophes(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[ßœæ]/g, (letter) => LETTER_EXPANSIONS[letter])
    .trim()
    .replace(/\s+/g, " ");

/** Shared normalization for answer-style comparisons. Ignores the answer marker. */
export const normalizeForComparison = (answer: string): string =>
  normalizeSpelling(stripAnswerMarker(answer));

/**
 * Normalization for telling English prompts apart. They have no answer marker,
 * so "friend (m)" and "friend (f)" are two different words.
 */
export const normalizeEnglishPrompt = (prompt: string): string => normalizeSpelling(prompt);

/**
 * Whether a typed letter fills one letter slot. Accents are optional, and the
 * first half of a two-letter spelling is enough ("s" fills the ß slot).
 */
export const matchesLetterSlot = (typed: string, expected: string): boolean => {
  const typedLetter = normalizeForComparison(typed);
  if (typedLetter === "") return false;
  const expectedLetter = normalizeForComparison(expected);
  return typedLetter === expectedLetter || typedLetter === expectedLetter[0];
};

const UMLAUT_SPELLINGS: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue" };

/** German keyboards aside, "schoen" is the standard way to type "schön". */
const spellOutUmlauts = (value: string): string =>
  value
    .normalize("NFC")
    .toLowerCase()
    .replace(/[äöü]/g, (letter) => UMLAUT_SPELLINGS[letter]);

/** Whether a fully typed answer is accepted for the stored one. */
export const matchesTypedAnswer = (typed: string, answer: string): boolean => {
  const normalizedTyped = normalizeForComparison(typed);
  return (
    normalizedTyped === normalizeForComparison(answer) ||
    normalizedTyped === normalizeForComparison(spellOutUmlauts(answer))
  );
};

export interface LetterSlot {
  char: string;
  originalIndex: number;
}

/**
 * Build typeable letter slots from a cleaned answer, skipping the characters
 * shown for free and keeping each kept letter's original index in the answer.
 */
export const buildLetterSlots = (cleanAnswer: string): LetterSlot[] => {
  const slots: LetterSlot[] = [];
  cleanAnswer.split("").forEach((char, idx) => {
    if (isAnswerLetter(char)) {
      slots.push({ char: char.toLowerCase(), originalIndex: idx });
    }
  });
  return slots;
};

export interface LetterSlotWord {
  /** Free characters printed before the word, e.g. the apostrophe of "l'eau". */
  prefix: string;
  slots: LetterSlot[];
}

/**
 * Bucket letter slots into per-word groups. A word boundary is a gap of more
 * than one in the slots' original indices (i.e. one or more free characters);
 * an apostrophe or hyphen in that gap is kept as the next word's prefix.
 * Pure so the grouping is unit-testable without React.
 */
export const groupSlotsByWord = (cleanAnswer: string, slots: LetterSlot[]): LetterSlotWord[] => {
  const words: LetterSlotWord[] = [];
  let nextIndex = 0;
  slots.forEach((slot) => {
    const current = words[words.length - 1];
    if (current && slot.originalIndex === nextIndex) {
      current.slots.push(slot);
    } else {
      words.push({
        prefix: cleanAnswer.slice(nextIndex, slot.originalIndex).trim(),
        slots: [slot],
      });
    }
    nextIndex = slot.originalIndex + 1;
  });
  return words;
};
