/** A finished recording of some text, ready to send to the browser. */
export interface SpeechClip {
  audio: Buffer;
  mimeType: string;
  /**
   * When each spoken word starts, in seconds, one entry per word the browser's
   * read-along counts (whitespace-separated tokens that hold a letter or digit).
   * Empty when the voice gives no timings.
   */
  wordStarts: number[];
}

/** Character timings as the paid voice reports them. */
export interface CharacterAlignment {
  characters: readonly string[];
  characterStartTimesSeconds: readonly number[];
}

const WORD_CHARACTER = /[\p{L}\p{N}]/u;

/**
 * Turns per-character timings into one start time per word, using the same
 * idea of a "word" as the browser read-along, so word N on screen lights up
 * when word N is said. Returns [] when the timings do not line up with the text.
 */
export function wordStartsFromAlignment(text: string, alignment: CharacterAlignment): number[] {
  const { characters, characterStartTimesSeconds: starts } = alignment;
  if (characters.join("") !== text || starts.length !== characters.length) return [];

  const wordStarts: number[] = [];
  let tokenStart: number | undefined;
  let tokenHasWord = false;
  const closeToken = (): void => {
    if (tokenStart !== undefined && tokenHasWord) wordStarts.push(Math.round(starts[tokenStart] * 1000) / 1000);
    tokenStart = undefined;
    tokenHasWord = false;
  };
  characters.forEach((character, index) => {
    if (/\s/u.test(character)) { closeToken(); return; }
    if (!tokenHasWord && WORD_CHARACTER.test(character)) {
      tokenStart = index;
      tokenHasWord = true;
    }
  });
  closeToken();
  return wordStarts;
}
