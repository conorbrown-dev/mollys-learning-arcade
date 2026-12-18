import { useEffect, useReducer } from "react";
import { loadStudentSession, saveStudentSession, studentApi, type StudentSession } from "../game/utils/studentSession";

/** Fired on window whenever the signed-in student's easy reading choices change. */
export const READING_SUPPORT_EVENT = "reading-support:change";

export interface ReadingSupport {
  /** Clear font, bigger and more spaced-out text, calm cream reading panels and read-along highlighting. */
  easyReading: boolean;
  /** A band that dims everything but the line being read. Only shows while easy reading is on. */
  readingRuler: boolean;
}

const OFF: ReadingSupport = { easyReading: false, readingRuler: false };

/** Easy reading is off unless the signed-in student turned it on. */
export function readingSupport(): ReadingSupport {
  try {
    const student = loadStudentSession()?.student;
    if (!student) return OFF;
    const easyReading = student.easyReading === true;
    return { easyReading, readingRuler: easyReading && student.readingRuler === true };
  } catch {
    return OFF;
  }
}

export function isEasyReadingOn(): boolean {
  return readingSupport().easyReading;
}

function applyLocally(session: StudentSession, changes: Partial<ReadingSupport>): void {
  saveStudentSession({ ...session, student: { ...session.student, ...changes } });
  window.dispatchEvent(new Event(READING_SUPPORT_EVENT));
}

/** Saves the choice for the signed-in student (on the server, so it follows them to any device). */
export async function setReadingSupport(changes: Partial<ReadingSupport>): Promise<void> {
  const session = loadStudentSession();
  if (!session) return;
  const previous: Partial<ReadingSupport> = {};
  if (changes.easyReading !== undefined) previous.easyReading = session.student.easyReading === true;
  if (changes.readingRuler !== undefined) previous.readingRuler = session.student.readingRuler === true;
  applyLocally(session, changes);
  if (session.demo) return;
  try {
    await studentApi(`/students/${session.student.id}/reading-support`, "PUT", changes);
  } catch (error) {
    const current = loadStudentSession();
    if (current?.student.id === session.student.id) applyLocally(current, previous);
    throw error;
  }
}

/** Re-renders when the easy reading choices change, here or in another tab. */
export function useReadingSupport(): ReadingSupport {
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    window.addEventListener(READING_SUPPORT_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(READING_SUPPORT_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return readingSupport();
}

/**
 * Marks the page for easy reading. The root `html` element carries the flag so
 * every rem-sized piece of text grows together, not just a few of them.
 */
export function useEasyReadingPage(): ReadingSupport {
  const support = useReadingSupport();
  useEffect(() => {
    const root = document.documentElement;
    if (support.easyReading) root.dataset.easyReading = "on";
    else delete root.dataset.easyReading;
    return () => { delete root.dataset.easyReading; };
  }, [support.easyReading]);
  return support;
}
