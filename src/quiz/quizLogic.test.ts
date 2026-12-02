import { describe, expect, it } from "vitest";
import { normalizeAnswer } from "./quizLogic";

describe("answer normalisation", () => {
  it("accepts spoken number words, phonemes, punctuation, and letter names", () => {
    expect(normalizeAnswer("Seven!")).toBe("7");
    expect(normalizeAnswer("ess")).toBe(normalizeAnswer("s"));
    expect(normalizeAnswer("uh")).toBe(normalizeAnswer("u"));
    expect(normalizeAnswer("mmm")).toBe(normalizeAnswer("/m/"));
    expect(normalizeAnswer("forty two")).toBe("42");
  });

  it("keeps a wrong spoken answer different", () => {
    expect(normalizeAnswer("eight")).not.toBe(normalizeAnswer("seven"));
  });
});
