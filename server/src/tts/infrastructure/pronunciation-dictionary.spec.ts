import { PronunciationDictionary } from "./pronunciation-dictionary";

describe("PronunciationDictionary", () => {
  it("knows short and long vowels from the CMU dictionary", () => {
    const dictionary = new PronunciationDictionary();
    expect(dictionary.vowelsOf("fish")).toBe("i");
    expect(dictionary.vowelsOf("Fight")).toBe("I");
    expect(dictionary.vowelsOf("cube")).toBe("U");
    expect(dictionary.vowelsOf("zzzqqq")).toBeUndefined();
  });
});
