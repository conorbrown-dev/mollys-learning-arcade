import { describe, expect, it } from "vitest";
import { parseWordStarts } from "./speech";
import { wordAtShare, wordStartShares } from "./readAlong";

describe("paid voice word timings", () => {
  it("reads the seconds each word starts at", () => {
    expect(parseWordStarts("0,0.42,1.05")).toEqual([0, 0.42, 1.05]);
  });

  it("ignores a missing or broken timing header so the estimate is used", () => {
    expect(parseWordStarts(null)).toEqual([]);
    expect(parseWordStarts("0,soon,1")).toEqual([]);
  });

  it("lines up with the read-along words, so the right word lights up at each moment", () => {
    const text = "Plants need sun.";
    const starts = parseWordStarts("0,0.6,1.1");
    expect(starts).toHaveLength(wordStartShares(text).length);
    expect(wordAtShare(starts, 0.7)).toBe(1);
    expect(wordAtShare(starts, 1.2)).toBe(2);
  });
});
