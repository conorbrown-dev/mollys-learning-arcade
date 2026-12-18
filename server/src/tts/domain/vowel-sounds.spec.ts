import { VOWEL_SOUNDS, splitAtVowelSounds, stretchedVowelIn } from "./vowel-sounds";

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
});
