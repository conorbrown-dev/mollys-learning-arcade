import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadStudentSession, saveStudentSession, type StudentSession } from "../game/utils/studentSession";
import { isReadAloudOn, setReadAloud } from "./readAloud";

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

describe("read-aloud switch", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", createStorage());
    vi.stubGlobal("window", new EventTarget());
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reads aloud by default, signed in or not", () => {
    expect(isReadAloudOn()).toBe(true);
    saveStudentSession(molly);
    expect(isReadAloudOn()).toBe(true);
  });

  it("follows the signed-in student's saved choice", () => {
    saveStudentSession({ ...molly, student: { ...molly.student, readAloud: false } });
    expect(isReadAloudOn()).toBe(false);
  });

  it("saves the choice on the server for that student", async () => {
    saveStudentSession(molly);
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "molly-1", readAloud: false }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    await setReadAloud(false);

    expect(isReadAloudOn()).toBe(false);
    expect(fetchMock).toHaveBeenCalledWith("/api/students/molly-1/read-aloud", expect.objectContaining({ method: "PUT", body: JSON.stringify({ enabled: false }) }));
  });

  it("puts the switch back when the server can't save it", async () => {
    saveStudentSession(molly);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    await expect(setReadAloud(false)).rejects.toThrow();
    expect(isReadAloudOn()).toBe(true);
  });

  it("keeps demo mode's choice on this device only", async () => {
    saveStudentSession({ ...molly, demo: true });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await setReadAloud(false);

    expect(loadStudentSession()?.student.readAloud).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
