import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadStudentSession, saveStudentSession, type StudentSession } from "../game/utils/studentSession";
import { readingSupport, setReadingSupport } from "./readingSupport";

function createStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, value); }
  };
}

const molly: StudentSession = { token: "token", student: { id: "molly-1", username: "molly", grade: "GRADE_1", subjects: ["ELA"] } };

describe("easy reading switch", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", createStorage());
    vi.stubGlobal("window", new EventTarget());
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is off until the student turns it on", () => {
    expect(readingSupport()).toEqual({ easyReading: false, readingRuler: false });
    saveStudentSession(molly);
    expect(readingSupport()).toEqual({ easyReading: false, readingRuler: false });
  });

  it("only shows the ruler while easy reading is on", () => {
    saveStudentSession({ ...molly, student: { ...molly.student, easyReading: false, readingRuler: true } });
    expect(readingSupport().readingRuler).toBe(false);
    saveStudentSession({ ...molly, student: { ...molly.student, easyReading: true, readingRuler: true } });
    expect(readingSupport()).toEqual({ easyReading: true, readingRuler: true });
  });

  it("saves the choice on the server for that student", async () => {
    saveStudentSession(molly);
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "molly-1", easyReading: true }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    await setReadingSupport({ easyReading: true });

    expect(readingSupport().easyReading).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith("/api/students/molly-1/reading-support", expect.objectContaining({ method: "PUT", body: JSON.stringify({ easyReading: true }) }));
  });

  it("puts the switch back when the server can't save it", async () => {
    saveStudentSession({ ...molly, student: { ...molly.student, easyReading: true } });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    await expect(setReadingSupport({ readingRuler: true })).rejects.toThrow();
    expect(readingSupport()).toEqual({ easyReading: true, readingRuler: false });
  });

  it("keeps demo mode's choice on this device only", async () => {
    saveStudentSession({ ...molly, demo: true });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await setReadingSupport({ easyReading: true });

    expect(loadStudentSession()?.student.easyReading).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
