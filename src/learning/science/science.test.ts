import { describe, expect, it } from "vitest";

import {
  attemptFor,
  bestScores,
  claimResult,
  isScienceGameResult,
  markStoryRead,
  scoreStars,
  takeStoryRead,
  type ScienceGameResult,
} from "./scienceScore";
import {
  SCIENCE_STORIES,
  gameQuestionCount,
  scienceQuizId,
  scienceRoute,
  scienceStory,
} from "./scienceStories";

function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() { return items.size; },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => { items.delete(key); },
    setItem: (key, value) => { items.set(key, String(value)); },
  };
}

const result: ScienceGameResult = { storyId: "germ-patrol", correct: 7, total: 8, durationMs: 41_000, finishedAt: 1 };

describe("science stories", () => {
  it("has well-formed stories and games", () => {
    const ids = new Set<string>();
    for (const story of SCIENCE_STORIES) {
      expect(ids.has(story.id)).toBe(false);
      ids.add(story.id);
      expect(story.panels.length).toBeGreaterThanOrEqual(4);
      expect(gameQuestionCount(story.game)).toBeGreaterThan(0);
      if (story.game.kind === "catch") {
        expect(story.game.keep.length).toBeGreaterThanOrEqual(5);
        expect(story.game.skip.length).toBeGreaterThanOrEqual(5);
      }
      if (story.game.kind === "sort") {
        expect(story.game.cards.some((card) => card.bin === 0)).toBe(true);
        expect(story.game.cards.some((card) => card.bin === 1)).toBe(true);
      }
      if (story.game.kind === "build") {
        const pieceIds = new Set(story.game.pieces.map((piece) => piece.id));
        for (const molecule of story.game.molecules)
          for (const atom of Object.keys(molecule.atoms)) expect(pieceIds.has(atom)).toBe(true);
      }
    }
    expect(SCIENCE_STORIES.map((story) => story.art).sort()).toEqual(["atom", "bacteria", "beaker", "plant"]);
  });

  it("reads story, game and score routes", () => {
    expect(scienceRoute("/learning/science/sprout-grows")).toEqual({ storyId: "sprout-grows", part: "story" });
    expect(scienceRoute("/learning/science/sprout-grows/game")).toEqual({ storyId: "sprout-grows", part: "game" });
    expect(scienceRoute("/learning/science/sprout-grows/score/")).toEqual({ storyId: "sprout-grows", part: "score" });
    expect(scienceRoute("/learning/progress")).toBeNull();
    expect(scienceStory("nope")).toBeUndefined();
  });
});

describe("science lesson scores", () => {
  it("turns a game result into stars and a saved quiz attempt", () => {
    expect(scoreStars({ correct: 10, total: 10 })).toBe(3);
    expect(scoreStars({ correct: 6, total: 8 })).toBe(2);
    expect(scoreStars({ correct: 4, total: 8 })).toBe(1);
    expect(scoreStars({ correct: 1, total: 8 })).toBe(0);
    const story = scienceStory("germ-patrol")!;
    expect(attemptFor(story, result)).toEqual({
      subject: "SCIENCE",
      grade: "K",
      standardCode: story.standardCode,
      quizId: "science-story:germ-patrol",
      correctAnswers: 7,
      questionCount: 8,
      durationMs: 41_000,
    });
  });

  it("keeps the best saved score per story and ignores other quizzes", () => {
    const best = bestScores([
      { quizId: scienceQuizId("germ-patrol"), correctAnswers: 5, questionCount: 8 },
      { quizId: scienceQuizId("germ-patrol"), correctAnswers: 8, questionCount: 8 },
      { quizId: "math:k", correctAnswers: 10, questionCount: 10 },
    ]);
    expect(best).toEqual({ "germ-patrol": { correct: 8, total: 8 } });
  });

  it("rejects results that are not a finished game", () => {
    expect(isScienceGameResult(result)).toBe(true);
    expect(isScienceGameResult({ ...result, correct: 9 })).toBe(false);
    expect(isScienceGameResult({ ...result, total: 0, correct: 0 })).toBe(false);
    expect(isScienceGameResult(null)).toBe(false);
  });

  it("counts each finished game once and earns one round per reading", () => {
    const storage = memoryStorage();
    expect(claimResult(result, storage)).toBe(true);
    expect(claimResult(result, storage)).toBe(false);
    expect(claimResult({ ...result, finishedAt: 2 }, storage)).toBe(true);

    expect(takeStoryRead("germ-patrol", storage)).toBe(false);
    markStoryRead("germ-patrol", storage);
    expect(takeStoryRead("germ-patrol", storage)).toBe(true);
    expect(takeStoryRead("germ-patrol", storage)).toBe(false);
  });
});
