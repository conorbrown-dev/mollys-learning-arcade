/**
 * Lesson narration writes a short vowel sound as a stretched letter, like
 * "Fff. Iii. Shh." for fish. Read as plain text, the paid voice says "Iii" as
 * a long ee and "Aaa" as a long ay, which teaches the wrong sound. So before a
 * recording, each stretched vowel is wrapped in a phoneme tag that spells out
 * the short sound. Only the ElevenLabs Flash v2 model reads phoneme tags, so
 * text with a tag is recorded with that model instead of the usual one.
 */

/** The English-only ElevenLabs model that understands phoneme tags. */
export const PHONEME_MODEL_ID = "eleven_flash_v2";

/** Short vowel sounds in CMU Arpabet: a as in apple, e as in egg, i as in itch, o as in octopus, u as in up. */
const SHORT_VOWEL_SOUNDS: Readonly<Record<string, string>> = { a: "AE1", e: "EH1", i: "IH1", o: "AA1", u: "AH1" };

/** A vowel written three or more times on its own, like "Iii" or "aaa". */
const STRETCHED_VOWEL = /(?<!\p{L})([aeiou])\1{2,}(?!\p{L})/giu;

/** What to send to ElevenLabs for one piece of text. */
export interface PaidSpeechRequest {
  /** The text sent to the voice, with phoneme tags where needed. */
  text: string;
  /** The model that should read it. */
  modelId: string;
  /**
   * For each character of the original text, where it sits in the sent text.
   * Lets per-character timings be traced back to the words on screen.
   */
  originalPositions: number[];
}

export function paidSpeechRequest(text: string, modelId: string): PaidSpeechRequest {
  let sent = "";
  const originalPositions: number[] = [];
  let copied = 0;
  const copyOriginal = (end: number): void => {
    for (; copied < end; copied += 1) {
      originalPositions.push(sent.length);
      sent += text[copied];
    }
  };

  for (const match of text.matchAll(STRETCHED_VOWEL)) {
    const start = match.index ?? 0;
    copyOriginal(start);
    sent += `<phoneme alphabet="cmu-arpabet" ph="${SHORT_VOWEL_SOUNDS[match[1].toLowerCase()]}">`;
    copyOriginal(start + match[0].length);
    sent += "</phoneme>";
  }
  copyOriginal(text.length);

  return { text: sent, modelId: sent === text ? modelId : PHONEME_MODEL_ID, originalPositions };
}

/**
 * The voice may report timings for the text it was sent, tags and all. Keeps
 * only the characters of the original text, so read-along can use them.
 * Returns undefined when the timings fit neither text.
 */
export function timingsForOriginal(
  original: string,
  request: PaidSpeechRequest,
  characters: readonly string[],
  starts: readonly number[],
): { characters: string[]; characterStartTimesSeconds: number[] } | undefined {
  const joined = characters.join("");
  if (joined === original) return { characters: [...characters], characterStartTimesSeconds: [...starts] };
  if (joined !== request.text || characters.length !== request.text.length) return undefined;
  return {
    characters: request.originalPositions.map((position) => characters[position]),
    characterStartTimesSeconds: request.originalPositions.map((position) => starts[position]),
  };
}
