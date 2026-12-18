import { afterEach, describe, expect, it, vi } from "vitest";
import {
  alignReadAlong,
  beginReadAlong,
  endReadAlong,
  moveReadAlong,
  readAlongSnapshot,
  readAlongWords,
  subscribeReadAlong,
  wordAtCharacter,
  wordAtShare,
  wordStartShares,
} from "./readAlong";

describe("read-along", () => {
  afterEach(() => endReadAlong());

  it("matches words on screen to spoken words whatever the punctuation or case", () => {
    expect(readAlongWords("Plants need sun! 🌞 They drink water.")).toEqual(["plants", "need", "sun", "they", "drink", "water"]);
  });

  it("finds a shown sentence inside a longer spoken one", () => {
    const spoken = readAlongWords("Read the sentence. The cat sat on the mat. Who sat on the mat?");
    const map = alignReadAlong(readAlongWords("Who sat on the mat?"), spoken);
    expect(map).toEqual([9, 10, 11, 12, 13]);
  });

  it("skips a word the voice adds or leaves out", () => {
    const map = alignReadAlong(readAlongWords("How many stars do you see?"), readAlongWords("How many yellow stars do you see"));
    expect(map).toEqual([0, 1, 3, 4, 5, 6]);
  });

  it("does not light up a short label from scattered common words", () => {
    const story = readAlongWords("Tap the seed and it will grow. Then go out to the garden and look on the leaves.");
    expect(alignReadAlong(readAlongWords("Tap next to go on"), story)).toBeNull();
    expect(alignReadAlong(readAlongWords("Find the word cat in the story"), readAlongWords("cat"))).toBeNull();
  });

  it("estimates word times from word length and pauses", () => {
    const starts = wordStartShares("I see a big, red dog.");
    expect(starts).toHaveLength(6);
    expect(starts[0]).toBe(0);
    expect(wordAtShare(starts, 0)).toBe(0);
    expect(wordAtShare(starts, 0.999)).toBe(5);
    expect(wordAtShare(starts, starts[3] + 0.001)).toBe(3);
  });

  it("turns a browser voice's character position into a word", () => {
    const text = "The sun is hot.";
    expect(wordAtCharacter(text, 0)).toBe(0);
    expect(wordAtCharacter(text, text.indexOf("is"))).toBe(2);
  });

  it("tells listeners about each utterance and ignores a finished one", () => {
    const listener = vi.fn();
    const stop = subscribeReadAlong(listener);
    const first = beginReadAlong("One two three");
    moveReadAlong(first, 1);
    expect(readAlongSnapshot()).toMatchObject({ index: 1, words: ["one", "two", "three"] });
    const second = beginReadAlong("Four five");
    moveReadAlong(first, 2);
    endReadAlong(first);
    expect(readAlongSnapshot()?.id).toBe(second);
    endReadAlong(second);
    expect(readAlongSnapshot()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(4);
    stop();
  });
});
