import { splitAtVowelSounds, type SpeechPart, type VowelLookup } from "./vowel-sounds";

/** How long the voice stops at "...": long enough for a child to say the word. */
export const PAUSE_SECONDS = 1;

/** A word that ends with "..." or "…" marks a pause after it. */
const ENDS_WITH_PAUSE = /(?:\.\.\.|…)["')\]]*$/u;
const HAS_WORD = /[\p{L}\p{N}]/u;

/**
 * Splits spoken text at each "..." into parts with a set silence between
 * them, because the voice alone barely stops at an ellipsis. Each piece ends
 * with a plain full stop. Empty when the text has no pause.
 */
export function splitAtPauses(text: string, options: { context?: string; lookup?: VowelLookup } = {}): SpeechPart[] {
  const words = text.split(/\s+/u).filter(Boolean);
  if (!words.slice(0, -1).some((word) => ENDS_WITH_PAUSE.test(word))) return [];

  const pieces: string[] = [];
  let run: string[] = [];
  for (const word of words) {
    if (!ENDS_WITH_PAUSE.test(word)) { run.push(word); continue; }
    const bare = word.replace(/\.\.\.|…/u, ".");
    if (HAS_WORD.test(bare)) run.push(bare);
    if (run.length > 0) pieces.push(run.join(" "));
    run = [];
  }
  if (run.length > 0) pieces.push(run.join(" "));

  const parts: SpeechPart[] = [];
  for (const piece of pieces) {
    const wordCount = piece.split(/\s+/u).filter((word) => HAS_WORD.test(word)).length;
    if (wordCount === 0) continue;
    if (parts.length > 0) parts.push({ kind: "pause", seconds: PAUSE_SECONDS });
    const sounded = splitAtVowelSounds(piece, options);
    parts.push(...(sounded.length > 0 ? sounded : [{ kind: "words" as const, text: piece, wordCount }]));
  }
  return parts;
}
