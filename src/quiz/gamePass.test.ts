import { describe, expect, it } from "vitest";
import { MAX_SAVED_ROUNDS, ROUND_MINUTES, accessFor, earnRound, emptyPass, leaveGame, loadPass, openFreePlay, startGame, timeLeftLabel } from "./gamePass";

const MINUTE = 60_000;

describe("game pass", () => {
  it("keeps games locked until a lesson is finished", () => {
    expect(accessFor(emptyPass(), 0)).toEqual({ kind: "locked" });
    expect(startGame(emptyPass(), 0)).toBeNull();
  });

  it("spends one earned round per game and ends it on leaving", () => {
    const earned = earnRound(emptyPass(), 0);
    expect(accessFor(earned, 0)).toEqual({ kind: "saved", rounds: 1 });
    const playing = startGame(earned, 1000)!;
    expect(playing.savedRounds).toBe(0);
    expect(accessFor(playing, 2000)).toEqual({ kind: "round", endsAt: 1000 + ROUND_MINUTES * MINUTE });
    expect(accessFor(leaveGame(playing, 3000), 3000)).toEqual({ kind: "locked" });
  });

  it("ends a round by itself when its time is up", () => {
    const playing = startGame(earnRound(emptyPass(), 0), 0)!;
    expect(accessFor(playing, ROUND_MINUTES * MINUTE + 1)).toEqual({ kind: "locked" });
  });

  it("saves up a few rounds at most", () => {
    let pass = emptyPass();
    for (let lesson = 0; lesson < MAX_SAVED_ROUNDS + 2; lesson += 1) pass = earnRound(pass, 0);
    expect(pass.savedRounds).toBe(MAX_SAVED_ROUNDS);
  });

  it("lets free play open every game without spending rounds until time is up", () => {
    const pass = openFreePlay(earnRound(emptyPass(), 0), 0, 15);
    expect(accessFor(pass, 0)).toEqual({ kind: "free-play", endsAt: 15 * MINUTE });
    const playing = startGame(pass, MINUTE)!;
    expect(playing.savedRounds).toBe(1);
    expect(accessFor(playing, 15 * MINUTE + 1)).toEqual({ kind: "saved", rounds: 1 });
  });

  it("reads a damaged saved pass as empty", () => {
    expect(loadPass("molly", { getItem: () => "not json" })).toEqual(emptyPass());
  });

  it("shows the time left as minutes and seconds", () => {
    expect(timeLeftLabel(9 * MINUTE + 5000, 0)).toBe("9:05");
    expect(timeLeftLabel(0, 5000)).toBe("0:00");
  });
});
