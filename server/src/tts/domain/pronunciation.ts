/**
 * Lesson narration writes a short vowel sound as a stretched letter, like
 * "Fff. Iii. Shh." for fish. Read as plain text, the paid voice says "Iii" as
 * a long sound (ee, or eye). Phoneme tags did not help either: the voice said
 * eye. So the stretched vowel is respelled the way a person would write the
 * short sound, "Ihh" for the i in fish, before it goes to the voice.
 *
 * Each respelling has the same length as what it replaces, so the voice's
 * per-character timings still line up with the words on screen.
 */

/** How to write each short vowel so the voice says it short: i as in itch, e as in egg, o as in octopus, u as in up. */
const SHORT_VOWEL_SPELLINGS: Readonly<Record<string, string>> = { e: "ehh", i: "ihh", o: "ahh", u: "uhh" };

/** A vowel written exactly three times on its own, like "Iii" or "uuu". Short a has no clear respelling, so it is left alone. */
const STRETCHED_VOWEL = /(?<!\p{L})([eiou])\1\1(?!\p{L})/giu;

function matchCase(spelling: string, written: string): string {
  if (written === written.toUpperCase()) return spelling.toUpperCase();
  if (written[0] === written[0].toUpperCase()) return spelling[0].toUpperCase() + spelling.slice(1);
  return spelling;
}

/** The text to send to the voice; the same as the input when nothing needs respelling. */
export function spokenText(text: string): string {
  return text.replace(STRETCHED_VOWEL, (written: string, vowel: string) => matchCase(SHORT_VOWEL_SPELLINGS[vowel.toLowerCase()], written));
}
