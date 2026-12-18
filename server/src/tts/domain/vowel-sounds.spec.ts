import { VOWEL_SOUNDS, consonantSkeleton, splitAtVowelSounds, stretchedVowelIn, type VowelLookup } from "./vowel-sounds";

const WORDS: Record<string, string> = { fish: "i", fight: "I", kite: "I", kit: "i", map: "a", camp: "a", sun: "u", stop: "o", cube: "U", letter: "ex0", makes: "A", middle: "ix0" };
const lookup: VowelLookup = (word) => WORDS[word];
const soundIds = (text: string, context?: string): string[] =>
  splitAtVowelSounds(text, { context, lookup }).flatMap((part) => (part.kind === "sound" ? [part.sound.id] : []));

describe("vowel sounds", () => {
  it("has the five short and five long vowels, each with its own id", () => {
    expect(VOWEL_SOUNDS).toHaveLength(10);
    expect(new Set(VOWEL_SOUNDS.map((sound) => sound.id)).size).toBe(10);
  });

  it("knows a short vowel said alone, with or without punctuation", () => {
    expect(stretchedVowelIn("Iii.")?.id).toBe("short-i");
    expect(stretchedVowelIn("aaa,")?.id).toBe("short-a");
    expect(stretchedVowelIn("fish")).toBeUndefined();
    expect(stretchedVowelIn("Iiii")).toBeUndefined();
  });

  it("splits at each vowel sound and keeps every read-along word in one part", () => {
    expect(splitAtVowelSounds("Fish stretches into fff, iii, shh. That is three sounds.")).toEqual([
      { kind: "words", text: "Fish stretches into fff,", wordCount: 4 },
      { kind: "sound", sound: expect.objectContaining({ id: "short-i" }) },
      { kind: "words", text: "shh. That is three sounds.", wordCount: 5 },
    ]);
    expect(splitAtVowelSounds("Ooo")).toEqual([{ kind: "sound", sound: expect.objectContaining({ id: "short-o" }) }]);
  });

  it("leaves text with no vowel sound alone", () => {
    expect(splitAtVowelSounds("Put these sounds together.")).toEqual([]);
  });

  it("spells consonants the way they sound", () => {
    expect(consonantSkeleton("camp")).toBe(consonantSkeleton("kmp"));
    expect(consonantSkeleton("fight")).toBe("ft");
    expect(consonantSkeleton("kite")).toBe("kt");
    expect(consonantSkeleton("fish")).toBe(consonantSkeleton("fsh"));
  });

  it("matches the vowel to the word being sounded out", () => {
    expect(soundIds("Fish stretches into fff, iii, shh.")).toEqual(["short-i"]);
    expect(soundIds("Fight stretches into fff, iii, tuh.")).toEqual(["long-i"]);
    expect(soundIds("kuh, iii, tuh", "Which word has a long i? kite")).toEqual(["long-i"]);
    expect(soundIds("kuh, aaa, mmm, puh", "Which word do these sounds make: c, a, m, p? camp cap can")).toEqual(["short-a"]);
    expect(soundIds("Put these sounds together: kuh, uuu, buh.", "cube tube tub")).toEqual(["long-u"]);
  });

  it("gives a lone vowel the length of the word the question is about", () => {
    expect(soundIds("iii", "Which letter makes the middle sound in kite?")).toEqual(["long-i"]);
    expect(soundIds("aaa", "Which letter makes the middle sound in kite?")).toEqual(["long-a"]);
    expect(soundIds("aaa", "What is the last sound in map?")).toEqual(["short-a"]);
  });

  it("keeps the written short vowel when the word is unknown or the choices disagree", () => {
    expect(soundIds("Put these sounds together: kuh, iii, tuh.", "kit kite")).toEqual(["short-i"]);
    expect(soundIds("zzz, ooo, buh")).toEqual(["short-o"]);
    expect(splitAtVowelSounds("Fight: fff, iii, tuh.").flatMap((part) => (part.kind === "sound" ? [part.sound.id] : []))).toEqual(["short-i"]);
  });
});
