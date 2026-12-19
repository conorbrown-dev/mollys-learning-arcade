import { PAUSE_SECONDS, splitAtPauses } from "./pauses";

describe("splitAtPauses", () => {
  it("splits at each ... into words and a set silence, ending each piece with a full stop", () => {
    expect(splitAtPauses("Say the word: net... What vowel sound do you hear in net?")).toEqual([
      { kind: "words", text: "Say the word: net.", wordCount: 4 },
      { kind: "pause", seconds: PAUSE_SECONDS },
      { kind: "words", text: "What vowel sound do you hear in net?", wordCount: 8 },
    ]);
  });

  it("handles more than one pause and the single-character ellipsis", () => {
    const parts = splitAtPauses("Say the word five… Now say the word fin... Which word has the long vowel sound?");
    expect(parts.map((part) => part.kind)).toEqual(["words", "pause", "words", "pause", "words"]);
  });

  it("leaves text with no pause, or only a trailing one, alone", () => {
    expect(splitAtPauses("Say the word net.")).toEqual([]);
    expect(splitAtPauses("And then...")).toEqual([]);
  });

  it("still plays vowel sounds from the library inside a piece", () => {
    const parts = splitAtPauses("Listen... mmm, aaa, puh. Which word is it? map");
    expect(parts.some((part) => part.kind === "sound")).toBe(true);
  });
});
