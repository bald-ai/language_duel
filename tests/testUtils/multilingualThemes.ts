/**
 * Theme content that exists in all three languages. It carries what sets them
 * apart: elided articles, "ß" and umlauts, noun capitals, a separable verb, and
 * translations of different lengths. No answer repeats in another language, so a
 * test can tell which deck a string came from.
 */

import type { Id } from "@/convex/_generated/dataModel";
import type { LearningLanguage } from "@/lib/languages";
import type { ThemeSentenceRound, ThemeWord } from "@/lib/themes/languageVersions";

const recording = (name: string) => `_storage_${name}` as Id<"_storage">;

export const MULTILINGUAL_WORDS: ThemeWord[] = [
  {
    word: "water",
    versions: {
      es: { answer: "el agua", wrongAnswers: ["el vino", "la leche", "el zumo", "el té", "la sopa", "el hielo"], ttsStorageId: recording("es_water") },
      fr: { answer: "l'eau (f)", wrongAnswers: ["le vin", "le lait", "le jus", "le thé", "la soupe", "la glace"], ttsStorageId: recording("fr_water") },
      de: { answer: "das Wasser", wrongAnswers: ["der Wein", "die Milch", "der Saft", "der Tee", "die Suppe", "das Eis"], ttsStorageId: recording("de_water") },
    },
  },
  {
    word: "street",
    versions: {
      es: { answer: "la calle", wrongAnswers: ["la plaza", "el puente", "el parque", "la acera", "la esquina", "el barrio"], ttsStorageId: recording("es_street") },
      fr: { answer: "la rue", wrongAnswers: ["la place", "le pont", "le parc", "le trottoir", "le coin", "le quartier"], ttsStorageId: recording("fr_street") },
      de: { answer: "die Straße", wrongAnswers: ["der Platz", "die Brücke", "der Park", "der Gehweg", "die Ecke", "das Viertel"], ttsStorageId: recording("de_street") },
    },
  },
  {
    word: "key",
    versions: {
      es: { answer: "la llave", wrongAnswers: ["la puerta", "el candado", "la cadena", "el timbre", "la ventana", "el techo"], ttsStorageId: recording("es_key") },
      fr: { answer: "la clé", wrongAnswers: ["la porte", "le cadenas", "la chaîne", "la sonnette", "la fenêtre", "le toit"], ttsStorageId: recording("fr_key") },
      de: { answer: "der Schlüssel", wrongAnswers: ["die Tür", "das Schloss", "die Kette", "die Klingel", "das Fenster", "das Dach"], ttsStorageId: recording("de_key") },
    },
  },
];

export const MULTILINGUAL_SENTENCES: ThemeSentenceRound[] = [
  {
    englishPrompt: "I drink coffee every morning",
    versions: {
      es: {
        targetSentence: "Tomo café todas las mañanas",
        wordMeanings: ["I drink", "coffee", "every", "the", "mornings"],
        freeWordPositions: [],
        distractors: ["noches", "bebe", "cada"],
        ttsStorageId: recording("es_drink"),
      },
      fr: {
        targetSentence: "Je bois du café tous les matins",
        wordMeanings: ["I", "drink", "some", "coffee", "every", "the", "mornings"],
        freeWordPositions: [],
        distractors: ["soirs", "boit", "chaque"],
        ttsStorageId: recording("fr_drink"),
      },
      de: {
        targetSentence: "Ich trinke jeden Morgen Kaffee",
        wordMeanings: ["I", "drink", "every", "morning", "coffee"],
        freeWordPositions: [],
        distractors: ["Abend", "trinkt", "jede"],
        ttsStorageId: recording("de_drink"),
      },
    },
  },
  {
    englishPrompt: "She calls her brother",
    versions: {
      es: {
        targetSentence: "Ella llama a su hermano",
        wordMeanings: ["she", "calls", "to", "her", "brother"],
        freeWordPositions: [],
        distractors: ["hermana", "llamo", "mi"],
        ttsStorageId: recording("es_calls"),
      },
      fr: {
        targetSentence: "Elle appelle son frère",
        wordMeanings: ["she", "calls", "her", "brother"],
        freeWordPositions: [],
        distractors: ["sœur", "appelles", "ma"],
        ttsStorageId: recording("fr_calls"),
      },
      de: {
        targetSentence: "Sie ruft ihren Bruder an",
        wordMeanings: ["she", "calls", "her", "brother", "up"],
        freeWordPositions: [],
        distractors: ["Schwester", "rufst", "auf"],
        ttsStorageId: recording("de_calls"),
      },
    },
  },
];

/** The same items with one language taken out of one of them. */
export function withoutLanguage<TItem extends { versions: Partial<Record<LearningLanguage, unknown>> }>(
  items: readonly TItem[],
  language: LearningLanguage,
  itemIndex = 0
): TItem[] {
  return items.map((item, index) => {
    if (index !== itemIndex) return item;
    const versions = { ...item.versions };
    delete versions[language];
    return { ...item, versions };
  });
}
