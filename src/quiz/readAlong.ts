/**
 * Read-along: which word the voice is saying right now.
 *
 * `speech.ts` reports each utterance as it plays. Text on the page that wants
 * to light up as it is read (see `ReadAlongText`) finds itself inside the
 * utterance by matching words, so the spoken text may be longer than the shown
 * text (a title and a summary read together) or a little different from it (a
 * spoken prompt that adds a word).
 */

export interface ReadAlongState {
  /** Changes for every new utterance. */
  id: number;
  /** The utterance's words, normalised with `readAlongWord`. */
  words: readonly string[];
  /** The word being spoken, or -1 before the first word starts. */
  index: number;
}

let state: ReadAlongState | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function publish(next: ReadAlongState | null): void {
  state = next;
  listeners.forEach((listener) => listener());
}

export function subscribeReadAlong(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function readAlongSnapshot(): ReadAlongState | null {
  return state;
}

/** Lower case letters and digits only, so "Plants!" on screen matches "plants" in speech. */
export function readAlongWord(token: string): string {
  return token.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "");
}

export function readAlongWords(text: string): string[] {
  return text.split(/\s+/).map(readAlongWord).filter(Boolean);
}

export function beginReadAlong(text: string): number {
  const id = nextId++;
  publish({ id, words: readAlongWords(text), index: -1 });
  return id;
}

export function moveReadAlong(id: number, index: number): void {
  if (!state || state.id !== id || state.index === index) return;
  publish({ ...state, index });
}

export function endReadAlong(id?: number): void {
  if (!state || (id !== undefined && state.id !== id)) return;
  publish(null);
}

/**
 * Where each word starts, as a share of the whole recording (0 to 1).
 * The speech service gives no word timings, so this estimates them: longer
 * words take longer to say, and the voice pauses after commas and full stops.
 */
export function wordStartShares(text: string): number[] {
  const tokens = text.split(/\s+/).filter((token) => readAlongWord(token));
  const weights = tokens.map((token) => {
    const letters = readAlongWord(token).length;
    const pause = /[.!?…]["')\]]*$/.test(token) ? 4 : /[,;:—–-]["')\]]*$/.test(token) ? 2 : 0;
    return 2 + letters + pause;
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  let elapsed = 0;
  return weights.map((weight) => {
    const start = elapsed / total;
    elapsed += weight;
    return start;
  });
}

/**
 * The word being said at `share` (0 to 1) of the way through the recording.
 * Works the same with start times in seconds and the playback time.
 */
export function wordAtShare(starts: readonly number[], share: number): number {
  let index = -1;
  for (let i = 0; i < starts.length && starts[i] <= share; i += 1) index = i;
  return index;
}

/** Which word a browser voice's boundary event (a character offset) has reached. */
export function wordAtCharacter(text: string, charIndex: number): number {
  return readAlongWords(text.slice(0, charIndex + 1)).length - 1;
}

/**
 * Maps each shown word to a spoken word, or -1 when it is not read.
 *
 * Uses the longest run of words the two have in common, in order. The match
 * only counts when most of the shown words are found close together, so a
 * short label is not lit up by a common word in a long story.
 */
export function alignReadAlong(shown: readonly string[], spoken: readonly string[]): number[] | null {
  const none = shown.map(() => -1);
  if (shown.length === 0 || spoken.length === 0) return null;
  const rows = shown.length + 1;
  const cols = spoken.length + 1;
  const table = new Uint16Array(rows * cols);
  for (let i = shown.length - 1; i >= 0; i -= 1) {
    for (let j = spoken.length - 1; j >= 0; j -= 1) {
      table[i * cols + j] = shown[i] === spoken[j]
        ? table[(i + 1) * cols + j + 1] + 1
        : Math.max(table[(i + 1) * cols + j], table[i * cols + j + 1]);
    }
  }
  const map = [...none];
  let i = 0;
  let j = 0;
  while (i < shown.length && j < spoken.length) {
    if (shown[i] === spoken[j]) { map[i] = j; i += 1; j += 1; }
    else if (table[(i + 1) * cols + j] >= table[i * cols + j + 1]) i += 1;
    else j += 1;
  }
  const matched = map.filter((index) => index >= 0);
  const needed = Math.max(Math.min(shown.length, 3), Math.ceil(shown.length * 0.6));
  if (matched.length < needed) return null;
  const span = matched[matched.length - 1] - matched[0] + 1;
  if (span > matched.length * 2 + 2) return null;
  return map;
}
