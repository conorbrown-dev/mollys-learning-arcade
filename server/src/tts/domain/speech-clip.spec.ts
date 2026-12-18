import { wordStartsFromAlignment } from "./speech-clip";

function alignment(text: string, secondsPerCharacter = 0.1) {
  const characters = [...text];
  return { characters, characterStartTimesSeconds: characters.map((_, index) => index * secondsPerCharacter) };
}

describe("wordStartsFromAlignment", () => {
  it("gives one start per spoken word, at its first letter", () => {
    const text = "Plants need \"sun\" and water!";
    expect(wordStartsFromAlignment(text, alignment(text))).toEqual([0, 0.7, 1.3, 1.8, 2.2]);
  });

  it("skips tokens with no letters, as the read-along does", () => {
    const text = "One — two";
    expect(wordStartsFromAlignment(text, alignment(text, 1))).toEqual([0, 6]);
  });

  it("returns nothing when the timings do not match the text", () => {
    expect(wordStartsFromAlignment("Hello", { characters: ["H", "i"], characterStartTimesSeconds: [0, 0.1] })).toEqual([]);
  });
});
