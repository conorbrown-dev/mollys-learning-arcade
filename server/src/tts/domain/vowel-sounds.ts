/**
 * The ten vowel sounds, each recorded once on its own and played wherever a
 * lesson says that sound by itself ("fff, iii, shh"). A sound said alone is
 * hard for a voice to get right inside a sentence, so it gets its own clip
 * that a grown-up can check on the sound check page.
 *
 * Changing a spelling records that sound again, because the saved clip is
 * keyed on the spelling.
 */
export interface VowelSound {
  id: string;
  /** How the sound check page names it. */
  label: string;
  /** A word with the sound, so a grown-up knows what to listen for. */
  example: string;
  /** What the voice is asked to say to make the sound. */
  spelling: string;
}

export const VOWEL_SOUNDS: readonly VowelSound[] = [
  { id: "short-a", label: "Short a", example: "apple", spelling: "aaa" },
  { id: "short-e", label: "Short e", example: "egg", spelling: "ehh" },
  { id: "short-i", label: "Short i", example: "fish", spelling: "ihh" },
  { id: "short-o", label: "Short o", example: "octopus", spelling: "ahh" },
  { id: "short-u", label: "Short u", example: "umbrella", spelling: "uhh" },
  { id: "long-a", label: "Long a", example: "cake", spelling: "ay" },
  { id: "long-e", label: "Long e", example: "tree", spelling: "ee" },
  { id: "long-i", label: "Long i", example: "kite", spelling: "eye" },
  { id: "long-o", label: "Long o", example: "boat", spelling: "oh" },
  { id: "long-u", label: "Long u", example: "cube", spelling: "you" },
];

export function vowelSound(id: string): VowelSound | undefined {
  return VOWEL_SOUNDS.find((sound) => sound.id === id);
}

/** Lessons write a short vowel said alone as the letter three times: "Iii". */
const STRETCHED_VOWEL = /^([aeiou])\1\1$/iu;
const EDGE_PUNCTUATION = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

/** The short vowel a word like "iii," stands for, if it is one. */
export function stretchedVowelIn(word: string): VowelSound | undefined {
  const match = STRETCHED_VOWEL.exec(word.replace(EDGE_PUNCTUATION, ""));
  return match ? vowelSound(`short-${match[1].toLowerCase()}`) : undefined;
}

/** A run of ordinary words to record as speech, or one vowel sound to play from the library. */
export type SpeechPart = { kind: "words"; text: string; wordCount: number } | { kind: "sound"; sound: VowelSound };

const HAS_WORD = /[\p{L}\p{N}]/u;

/**
 * Splits text at each vowel sound said alone. Every whitespace-separated word
 * the read-along counts lands in exactly one part, so timings still line up.
 * Returns [] when the text has no such sound.
 */
export function splitAtVowelSounds(text: string): SpeechPart[] {
  const words = text.split(/\s+/u).filter(Boolean);
  if (!words.some((word) => stretchedVowelIn(word))) return [];
  const parts: SpeechPart[] = [];
  let run: string[] = [];
  const closeRun = (): void => {
    const wordCount = run.filter((word) => HAS_WORD.test(word)).length;
    if (wordCount > 0) parts.push({ kind: "words", text: run.join(" "), wordCount });
    run = [];
  };
  for (const word of words) {
    const sound = stretchedVowelIn(word);
    if (!sound) { run.push(word); continue; }
    closeRun();
    parts.push({ kind: "sound", sound });
  }
  closeRun();
  return parts;
}
