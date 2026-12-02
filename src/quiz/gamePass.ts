import { useCallback, useEffect, useState } from "react";

/**
 * Games follow lessons: finishing a learning session earns one game round,
 * and a grown-up's code opens timed free play. The pass lives on this device,
 * one per student.
 */

/** How long one earned round may last before it ends by itself. */
export const ROUND_MINUTES = 10;
/** Earned rounds a student can save up. */
export const MAX_SAVED_ROUNDS = 3;
export const FREE_PLAY_CHOICES = [15, 30] as const;

export type GamePass = {
  /** Rounds earned and not started yet. */
  savedRounds: number;
  /** When the round being played ends, while one is running. */
  roundEndsAt: number | null;
  /** When free play ends, while it is open. */
  freePlayEndsAt: number | null;
};

export type GameAccess =
  | { kind: "free-play"; endsAt: number }
  | { kind: "round"; endsAt: number }
  | { kind: "saved"; rounds: number }
  | { kind: "locked" };

const EMPTY: GamePass = { savedRounds: 0, roundEndsAt: null, freePlayEndsAt: null };
const MINUTE = 60_000;
const CHANGE_EVENT = "game-pass:change";

export function emptyPass(): GamePass {
  return { ...EMPTY };
}

/** Drops a round or free play whose time is up. */
export function settle(pass: GamePass, now: number): GamePass {
  return {
    savedRounds: Math.max(0, Math.min(MAX_SAVED_ROUNDS, Math.floor(pass.savedRounds))),
    roundEndsAt: pass.roundEndsAt !== null && pass.roundEndsAt > now ? pass.roundEndsAt : null,
    freePlayEndsAt: pass.freePlayEndsAt !== null && pass.freePlayEndsAt > now ? pass.freePlayEndsAt : null,
  };
}

/** What the student may do with games right now. Free play wins over a round. */
export function accessFor(pass: GamePass, now: number): GameAccess {
  const current = settle(pass, now);
  if (current.freePlayEndsAt !== null) return { kind: "free-play", endsAt: current.freePlayEndsAt };
  if (current.roundEndsAt !== null) return { kind: "round", endsAt: current.roundEndsAt };
  if (current.savedRounds > 0) return { kind: "saved", rounds: current.savedRounds };
  return { kind: "locked" };
}

export function canPlay(pass: GamePass, now: number): boolean {
  return accessFor(pass, now).kind !== "locked";
}

/** A finished lesson adds one round, up to the saved limit. */
export function earnRound(pass: GamePass, now: number): GamePass {
  const current = settle(pass, now);
  return { ...current, savedRounds: Math.min(MAX_SAVED_ROUNDS, current.savedRounds + 1) };
}

/**
 * Starting a game. Free play and a running round cost nothing; otherwise one
 * saved round is spent and its clock starts. Returns null when no game is open.
 */
export function startGame(pass: GamePass, now: number): GamePass | null {
  const current = settle(pass, now);
  if (current.freePlayEndsAt !== null || current.roundEndsAt !== null) return current;
  if (current.savedRounds < 1) return null;
  return { ...current, savedRounds: current.savedRounds - 1, roundEndsAt: now + ROUND_MINUTES * MINUTE };
}

/** Leaving a game ends the round; free play keeps running until its time is up. */
export function leaveGame(pass: GamePass, now: number): GamePass {
  return { ...settle(pass, now), roundEndsAt: null };
}

export function openFreePlay(pass: GamePass, now: number, minutes: number): GamePass {
  return { ...settle(pass, now), freePlayEndsAt: now + minutes * MINUTE };
}

/** The time left, as the student reads it: "9:05". */
export function timeLeftLabel(endsAt: number, now: number): string {
  const seconds = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function storageKey(studentId: string): string {
  return `game-pass:${studentId}`;
}

export function loadPass(studentId: string, storage: Pick<Storage, "getItem"> | undefined = safeStorage()): GamePass {
  try {
    const raw = storage?.getItem(storageKey(studentId));
    if (!raw) return emptyPass();
    const parsed = JSON.parse(raw) as Partial<GamePass>;
    return {
      savedRounds: typeof parsed.savedRounds === "number" ? parsed.savedRounds : 0,
      roundEndsAt: typeof parsed.roundEndsAt === "number" ? parsed.roundEndsAt : null,
      freePlayEndsAt: typeof parsed.freePlayEndsAt === "number" ? parsed.freePlayEndsAt : null,
    };
  } catch {
    return emptyPass();
  }
}

export function savePass(studentId: string, pass: GamePass, storage: Pick<Storage, "setItem"> | undefined = safeStorage()): void {
  try {
    storage?.setItem(storageKey(studentId), JSON.stringify(pass));
  } catch {
    // A blocked storage only means the pass is not remembered.
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Changes the saved pass for a student and returns the result. */
export function updatePass(studentId: string, change: (pass: GamePass, now: number) => GamePass | null): GamePass | null {
  const now = Date.now();
  const next = change(loadPass(studentId), now);
  if (next) savePass(studentId, next);
  return next;
}

/** The student's pass, kept fresh across pages; with tick, the clock moves once a second. */
export function useGamePass(studentId: string | null, tick = true): { pass: GamePass; now: number } {
  const [pass, setPass] = useState<GamePass>(() => (studentId ? loadPass(studentId) : emptyPass()));
  const [now, setNow] = useState(() => Date.now());
  const reload = useCallback(() => setPass(studentId ? loadPass(studentId) : emptyPass()), [studentId]);
  useEffect(() => {
    reload();
    window.addEventListener(CHANGE_EVENT, reload);
    window.addEventListener("storage", reload);
    const timer = tick ? window.setInterval(() => setNow(Date.now()), 1000) : undefined;
    return () => {
      window.removeEventListener(CHANGE_EVENT, reload);
      window.removeEventListener("storage", reload);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [reload, tick]);
  return { pass, now };
}

function safeStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}
