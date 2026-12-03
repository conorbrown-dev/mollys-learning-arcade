import { loadStudentSession, studentApi } from "../../game/utils/studentSession";
import { SCIENCE_STORIES, scienceQuizId, type ScienceStory } from "./scienceStories";

/** What a science game hands back when it ends. */
export type ScienceGameResult = {
  storyId: string;
  correct: number;
  total: number;
  durationMs: number;
  /** When the game ended; also tells one finished game from the next. */
  finishedAt: number;
};

export type ScienceScore = { correct: number; total: number };

/** Event the Phaser science game sends when it ends, and when the player backs out. */
export const SCIENCE_GAME_FINISHED = "science-game:finished";
export const SCIENCE_GAME_EXIT = "science-game:exit";

/** The same pass mark the learning checks use. */
export const SCIENCE_PASS_PERCENT = 75;

export function scorePercent(score: ScienceScore): number {
  if (score.total <= 0) return 0;
  return Math.round((Math.max(0, Math.min(score.correct, score.total)) / score.total) * 100);
}

/** 3 stars for 90% and up, 2 for the 75% pass mark, 1 for half, otherwise none yet. */
export function scoreStars(score: ScienceScore): 0 | 1 | 2 | 3 {
  const percent = scorePercent(score);
  if (percent >= 90) return 3;
  if (percent >= SCIENCE_PASS_PERCENT) return 2;
  if (percent >= 50) return 1;
  return 0;
}

export function scoreCheer(score: ScienceScore): string {
  const stars = scoreStars(score);
  if (stars === 3) return "Super scientist!";
  if (stars === 2) return "Great science work!";
  if (stars === 1) return "Good try! Play again to earn more stars.";
  return "Scientists try again and again. Play again!";
}

export function isScienceGameResult(value: unknown): value is ScienceGameResult {
  if (!value || typeof value !== "object") return false;
  const result = value as Partial<ScienceGameResult>;
  return typeof result.storyId === "string"
    && Number.isInteger(result.correct) && Number.isInteger(result.total)
    && (result.total ?? 0) > 0 && (result.correct ?? -1) >= 0 && (result.correct ?? 0) <= (result.total ?? 0)
    && typeof result.durationMs === "number" && typeof result.finishedAt === "number";
}

/** The body for the existing quiz-attempts endpoint: a science lesson is saved like a quiz. */
export function attemptFor(story: ScienceStory, result: ScienceGameResult) {
  return {
    subject: "SCIENCE" as const,
    grade: story.grade,
    standardCode: story.standardCode,
    quizId: scienceQuizId(story.id),
    correctAnswers: result.correct,
    questionCount: result.total,
    durationMs: Math.max(0, Math.round(result.durationMs)),
  };
}

type SavedAttempt = { quizId: string; correctAnswers: number; questionCount: number };

/** The best saved score for each story, from a list of saved attempts. */
export function bestScores(attempts: readonly SavedAttempt[]): Record<string, ScienceScore> {
  const best: Record<string, ScienceScore> = {};
  for (const story of SCIENCE_STORIES) {
    const quizId = scienceQuizId(story.id);
    for (const attempt of attempts) {
      if (attempt.quizId !== quizId || attempt.questionCount <= 0) continue;
      const score = { correct: attempt.correctAnswers, total: attempt.questionCount };
      const current = best[story.id];
      if (!current || scorePercent(score) > scorePercent(current)) best[story.id] = score;
    }
  }
  return best;
}

function signedInStudentId(): string | null {
  const session = loadStudentSession();
  return session && !session.demo ? session.student.id : null;
}

export async function saveScienceScore(story: ScienceStory, result: ScienceGameResult): Promise<void> {
  const studentId = signedInStudentId();
  if (!studentId) return;
  await studentApi(`/students/${studentId}/quiz-attempts`, "POST", attemptFor(story, result));
}

export async function loadScienceScores(): Promise<Record<string, ScienceScore>> {
  const studentId = signedInStudentId();
  if (!studentId) return {};
  const progress = await studentApi<{ recentQuizAttempts?: SavedAttempt[] }>(`/students/${studentId}/progress`);
  return bestScores(progress.recentQuizAttempts ?? []);
}

/*
 * Reading a story and then finishing its game is one finished lesson, and
 * earns one game round. The story marks itself read here; the score page
 * spends the mark, so playing the game again from the score page saves a new
 * score without earning another round.
 */
const READ_PREFIX = "science-story-read:";
const COUNTED_KEY = "science-results-counted";

function session(): Storage | undefined {
  try { return typeof window === "undefined" ? undefined : window.sessionStorage; } catch { return undefined; }
}

export function markStoryRead(storyId: string, storage: Pick<Storage, "setItem"> | undefined = session()): void {
  try { storage?.setItem(READ_PREFIX + storyId, "1"); } catch { /* not remembered */ }
}

/** True once per reading: the first finished game after the story was read. */
export function takeStoryRead(storyId: string, storage: Pick<Storage, "getItem" | "removeItem"> | undefined = session()): boolean {
  try {
    if (storage?.getItem(READ_PREFIX + storyId) !== "1") return false;
    storage.removeItem(READ_PREFIX + storyId);
    return true;
  } catch {
    return false;
  }
}

/** Whether this finished game was already saved, so a reload or a second render cannot save it twice. */
export function claimResult(result: ScienceGameResult, storage: Pick<Storage, "getItem" | "setItem"> | undefined = session()): boolean {
  const id = `${result.storyId}:${result.finishedAt}`;
  try {
    const counted = JSON.parse(storage?.getItem(COUNTED_KEY) ?? "[]") as unknown;
    const list = Array.isArray(counted) ? counted.filter((item): item is string => typeof item === "string") : [];
    if (list.includes(id)) return false;
    storage?.setItem(COUNTED_KEY, JSON.stringify([...list.slice(-19), id]));
    return true;
  } catch {
    return true;
  }
}
