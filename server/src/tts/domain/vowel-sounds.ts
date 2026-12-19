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
  /**
   * When set, `spelling` is a short word and only its first letters are kept.
   * Short i said alone ("ih") came out as a long i, but the voice always says
   * the i in "it" short, so it records "it" and keeps the sound before the t.
   */
  keepLetters?: number;
}

export const VOWEL_SOUNDS: readonly VowelSound[] = [
  { id: "short-a", label: "Short a", example: "apple", spelling: "aa" },
  { id: "short-e", label: "Short e", example: "egg", spelling: "eh" },
  { id: "short-i", label: "Short i", example: "fish", spelling: "it", keepLetters: 1 },
  { id: "short-o", label: "Short o", example: "octopus", spelling: "ah" },
  { id: "short-u", label: "Short u", example: "umbrella", spelling: "uh" },
  { id: "long-a", label: "Long a", example: "cake", spelling: "ay" },
  { id: "long-e", label: "Long e", example: "tree", spelling: "ee" },
  { id: "long-i", label: "Long i", example: "kite", spelling: "eye" },
  { id: "long-o", label: "Long o", example: "boat", spelling: "oh" },
  { id: "long-u", label: "Long u", example: "cube", spelling: "you" },
];

export function vowelSound(id: string): VowelSound | undefined {
  return VOWEL_SOUNDS.find((sound) => sound.id === id);
}

/** Lessons write a vowel said alone as the letter three times: "Iii". */
const STRETCHED_VOWEL = /^([aeiou])\1\1$/iu;
const EDGE_PUNCTUATION = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

/**
 * Consonant sounds as lessons write them when said alone, and the letters
 * each stands for. Used to work out which word a row of sounds spells.
 */
const CONSONANT_SOUNDS: Readonly<Record<string, string>> = {
  fff: "f", sss: "s", mmm: "m", nnn: "n", lll: "l", rrr: "r", vvv: "v", zzz: "z", shh: "sh",
  buh: "b", kuh: "k", duh: "d", guh: "g", huh: "h", juh: "j", puh: "p", tuh: "t", wuh: "w", yuh: "y", kwuh: "kw",
  ks: "ks", ch: "ch", th: "th",
};

/** Words that name the task, never the word being sounded out ("the middle sound in kite"). */
const TASK_WORDS = new Set([
  "a", "an", "and", "the", "in", "is", "it", "of", "on", "to", "do", "you", "your", "what", "which", "where", "who",
  "hear", "say", "said", "listen", "sound", "sounds", "letter", "letters", "word", "words", "make", "makes", "made",
  "first", "middle", "last", "end", "ending", "order", "put", "these", "this", "that", "they", "together", "find",
  "pick", "choose", "spell", "spells", "with", "has", "have", "into", "stretch", "stretches", "blend", "blends",
]);

/**
 * Looks up a word's vowel sounds: one letter per vowel (a e i o u short,
 * A E I O U long, x anything else), then the stressed vowel's index when the
 * word has more than one. Undefined for a word it does not know.
 */
export type VowelLookup = (word: string) => string | undefined;

/** The short vowel a word like "iii," is written as, if it is one. */
export function stretchedVowelIn(word: string): VowelSound | undefined {
  const match = STRETCHED_VOWEL.exec(word.replace(EDGE_PUNCTUATION, ""));
  return match ? vowelSound(`short-${match[1].toLowerCase()}`) : undefined;
}

/** A run of ordinary words to record as speech, or one vowel sound to play from the library. */
export type SpeechPart =
  | { kind: "words"; text: string; wordCount: number }
  | { kind: "sound"; sound: VowelSound }
  /** Silence of a set length, from a "..." in the text. */
  | { kind: "pause"; seconds: number };

const HAS_WORD = /[\p{L}\p{N}]/u;

type SoundToken = { kind: "vowel"; letter: string } | { kind: "consonant"; letters: string };

function soundToken(word: string): SoundToken | undefined {
  const bare = word.replace(EDGE_PUNCTUATION, "").toLowerCase();
  const vowel = STRETCHED_VOWEL.exec(bare);
  if (vowel) return { kind: "vowel", letter: vowel[1] };
  const consonant = CONSONANT_SOUNDS[bare];
  return consonant ? { kind: "consonant", letters: consonant } : undefined;
}

/**
 * The consonants of a spelling, written the way they sound, so "camp" and
 * "kuh, aaa, mmm, puh" both come out as "kmp" and "fight" and "fff, tuh" as "ft".
 */
export function consonantSkeleton(spelling: string): string {
  return spelling.toLowerCase()
    .replace(/^kn/u, "n").replace(/^wr/u, "r").replace(/mb$/u, "m").replace(/gh(?=t|$)/gu, "")
    .replace(/ph/gu, "f").replace(/wh/gu, "w").replace(/ch/gu, "C").replace(/sh/gu, "S").replace(/th/gu, "T")
    .replace(/ck/gu, "k").replace(/qu?/gu, "kw").replace(/x/gu, "ks").replace(/c/gu, "k")
    .replace(/(?!^)y/gu, "").replace(/[aeiou]/gu, "")
    .replace(/(.)\1+/gu, "$1");
}

function soundFor(vowelClass: string | undefined): VowelSound | undefined {
  if (!vowelClass || vowelClass === "x") return undefined;
  const lower = vowelClass.toLowerCase();
  return vowelSound(`${vowelClass === lower ? "short" : "long"}-${lower}`);
}

/** The vowel sounds a word says, one for each of `count` written vowels, or undefined. */
function vowelsOfWord(entry: string, count: number): Array<VowelSound | undefined> | undefined {
  const classes = entry.replace(/\d+$/u, "").split("");
  const stressed = Number(/\d+$/u.exec(entry)?.[0] ?? 0);
  if (classes.length === count) return classes.map(soundFor);
  if (count === 1) return [soundFor(classes[stressed])];
  return undefined;
}

function plainWords(text: string): string[] {
  return text.split(/\s+/u)
    .map((word) => word.replace(EDGE_PUNCTUATION, "").toLowerCase())
    .filter((word) => /^[a-z]+(?:'[a-z]+)?$/u.test(word) && !soundToken(word));
}

/**
 * Picks the sound for each written vowel in one row of sounds. The row is
 * matched to the word it spells, found in the same text or else in the
 * context (the question or its answer choices), and the dictionary says
 * whether that word's vowel is short or long: "kuh, iii, tuh" next to "kite"
 * plays long i. A lone vowel takes its length from the word the question is
 * about. With no word to go by, or words that disagree, a written vowel
 * stays short, as lessons have always meant it.
 */
function resolveRow(row: readonly SoundToken[], text: string, context: string, lookup: VowelLookup | undefined): VowelSound[] {
  const written = row.flatMap((token) => (token.kind === "vowel" ? [token.letter] : []));
  const fallback = written.map((letter) => vowelSound(`short-${letter}`)!);
  if (!lookup) return fallback;
  const skeleton = consonantSkeleton(row.map((token) => (token.kind === "consonant" ? token.letters : "")).join(""));

  if (skeleton) {
    for (const source of [text, context]) {
      const readings = [...new Set(plainWords(source))]
        .filter((word) => consonantSkeleton(word) === skeleton)
        .map((word) => lookup(word))
        .filter((entry): entry is string => entry !== undefined)
        .map((entry) => vowelsOfWord(entry, written.length))
        .filter((sounds): sounds is Array<VowelSound | undefined> => sounds !== undefined);
      if (readings.length === 0) continue;
      const ids = new Set(readings.map((sounds) => sounds.map((sound) => sound?.id ?? "").join(",")));
      if (ids.size !== 1) return fallback;
      return readings[0].map((sound, index) => sound ?? fallback[index]);
    }
    return fallback;
  }

  // A vowel on its own, like the choice "i" in "Which letter makes the middle sound in kite?".
  const target = [...plainWords(context || text)].reverse().find((word) => !TASK_WORDS.has(word) && lookup(word));
  const entry = target ? lookup(target) : undefined;
  const stressed = entry ? vowelsOfWord(entry, 1)?.[0] : undefined;
  if (!stressed) return fallback;
  const length = stressed.id.startsWith("long-") ? "long" : "short";
  return written.map((letter) => vowelSound(`${length}-${letter}`)!);
}

/**
 * Splits text at each vowel said alone, choosing a short or long recording
 * for it from the word being sounded out. Every whitespace-separated word the
 * read-along counts lands in exactly one part, so timings still line up.
 * Returns [] when the text has no such sound.
 */
export function splitAtVowelSounds(text: string, options: { context?: string; lookup?: VowelLookup } = {}): SpeechPart[] {
  const words = text.split(/\s+/u).filter(Boolean);
  const tokens = words.map(soundToken);
  if (!tokens.some((token) => token?.kind === "vowel")) return [];

  // Each row of sounds said in a line ("fff, iii, shh") is sounded out together.
  const chosen = new Map<number, VowelSound>();
  for (let start = 0; start < words.length;) {
    if (!tokens[start]) { start += 1; continue; }
    let end = start;
    while (end < words.length && tokens[end]) end += 1;
    const row = tokens.slice(start, end) as SoundToken[];
    const sounds = resolveRow(row, text, options.context ?? "", options.lookup);
    let next = 0;
    for (let index = start; index < end; index += 1) {
      if (tokens[index]?.kind === "vowel") chosen.set(index, sounds[next++]);
    }
    start = end;
  }

  const parts: SpeechPart[] = [];
  let run: string[] = [];
  const closeRun = (): void => {
    const wordCount = run.filter((word) => HAS_WORD.test(word)).length;
    if (wordCount > 0) parts.push({ kind: "words", text: run.join(" "), wordCount });
    run = [];
  };
  words.forEach((word, index) => {
    const sound = chosen.get(index);
    if (!sound) { run.push(word); return; }
    closeRun();
    parts.push({ kind: "sound", sound });
  });
  closeRun();
  return parts;
}
