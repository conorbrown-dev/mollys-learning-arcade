import { useEffect, useReducer } from "react";
import { loadStudentSession, saveStudentSession, studentApi, type StudentSession } from "../game/utils/studentSession";

/** Fired on window whenever the signed-in student's read-aloud choice changes. */
export const READ_ALOUD_EVENT = "read-aloud:change";

/**
 * Read-aloud is on unless the signed-in student turned it off. Students who
 * can read for themselves switch it off; early readers leave it on.
 */
export function isReadAloudOn(): boolean {
  try {
    return loadStudentSession()?.student.readAloud !== false;
  } catch {
    return true;
  }
}

function applyLocally(session: StudentSession, enabled: boolean): void {
  saveStudentSession({ ...session, student: { ...session.student, readAloud: enabled } });
  window.dispatchEvent(new Event(READ_ALOUD_EVENT));
}

/** Saves the choice for the signed-in student (on the server, so it follows them to any device). */
export async function setReadAloud(enabled: boolean): Promise<void> {
  const session = loadStudentSession();
  if (!session) return;
  const previous = session.student.readAloud !== false;
  applyLocally(session, enabled);
  if (session.demo) return;
  try {
    await studentApi(`/students/${session.student.id}/read-aloud`, "PUT", { enabled });
  } catch (error) {
    const current = loadStudentSession();
    if (current?.student.id === session.student.id) applyLocally(current, previous);
    throw error;
  }
}

/** Re-renders when the read-aloud choice changes, here or in another tab. */
export function useReadAloud(): boolean {
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    window.addEventListener(READ_ALOUD_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(READ_ALOUD_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return isReadAloudOn();
}
