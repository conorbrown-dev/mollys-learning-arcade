import { useState } from "react";
import { loadStudentSession } from "../game/utils/studentSession";
import { setReadAloud, useReadAloud } from "../quiz/readAloud";
import { speak, stopSpeaking } from "../quiz/speech";

/**
 * The signed-in student's own switch for hover and automatic read-aloud.
 * Speaker and "Hear it" buttons keep working either way.
 */
export function ReadAloudToggle(): JSX.Element | null {
  const isOn = useReadAloud();
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  if (!loadStudentSession()) return null;

  const toggle = async (): Promise<void> => {
    const next = !isOn;
    setError("");
    setIsSaving(true);
    if (!next) stopSpeaking();
    try {
      await setReadAloud(next);
      if (next) void speak("Okay, I will read to you.", { requested: true });
    } catch {
      setError("That didn't save. Try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <span className="read-aloud-control">
      <button
        type="button"
        className="read-aloud-toggle"
        aria-pressed={isOn}
        disabled={isSaving}
        title={isOn ? "I read words out loud for you. Tap to read by yourself." : "You read by yourself. Tap if you want me to read out loud."}
        onClick={() => void toggle()}
      >
        <span aria-hidden="true">{isOn ? "🔊" : "🔇"}</span> Read to me: {isOn ? "On" : "Off"}
      </button>
      {error && <span className="read-aloud-error" role="alert">{error}</span>}
    </span>
  );
}
