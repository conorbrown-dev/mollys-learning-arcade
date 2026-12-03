import { describe, expect, it } from "vitest";
import { DEFAULT_LEARNING_THEME, loadLearningTheme, saveLearningTheme } from "./learningTheme";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
}

describe("learning theme", () => {
  it("starts on sunshine when nothing is saved", () => {
    expect(loadLearningTheme(memoryStorage())).toBe("sunshine");
    expect(DEFAULT_LEARNING_THEME).toBe("sunshine");
  });

  it("remembers a saved theme", () => {
    const storage = memoryStorage();
    saveLearningTheme("galaxy", storage);
    expect(loadLearningTheme(storage)).toBe("galaxy");
    saveLearningTheme("fantasy", storage);
    expect(loadLearningTheme(storage)).toBe("fantasy");
    saveLearningTheme("lab", storage);
    expect(loadLearningTheme(storage)).toBe("lab");
  });

  it("falls back to sunshine for an unknown value or broken storage", () => {
    expect(loadLearningTheme(memoryStorage({ "learning-theme": "neon" }))).toBe("sunshine");
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadLearningTheme(broken)).toBe("sunshine");
    expect(() =>
      saveLearningTheme("galaxy", {
        setItem: () => {
          throw new Error("full");
        },
      }),
    ).not.toThrow();
  });
});
