import { useState } from "react";
import { loadStudentSession } from "../game/utils/studentSession";
import { setReadingSupport, useReadingSupport, type ReadingSupport } from "../quiz/readingSupport";
import { speak } from "../quiz/speech";

/**
 * The signed-in student's own easy reading switch, saved for them on any
 * device. When it is on, a second switch shows the reading ruler.
 */
export function EasyReadingToggle(): JSX.Element | null {
  const { easyReading, readingRuler } = useReadingSupport();
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  if (!loadStudentSession()) return null;

  const save = async (changes: Partial<ReadingSupport>, spoken: string): Promise<void> => {
    setError("");
    setIsSaving(true);
    try {
      await setReadingSupport(changes);
      void speak(spoken, { readAlong: false });
    } catch {
      setError("That didn't save. Try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <span className="easy-reading-control">
      <button
        type="button"
        className="easy-reading-toggle"
        aria-pressed={easyReading}
        disabled={isSaving}
        title={easyReading ? "Big, clear, spaced-out words. Tap for the usual look." : "Tap for big, clear, spaced-out words that light up as they are read."}
        onClick={() => void save({ easyReading: !easyReading }, easyReading ? "Easy reading off." : "Easy reading on.")}
      >
        <span aria-hidden="true">Aa</span> Easy reading: {easyReading ? "On" : "Off"}
      </button>
      {easyReading && (
        <button
          type="button"
          className="easy-reading-toggle reading-ruler-toggle"
          aria-pressed={readingRuler}
          disabled={isSaving}
          title={readingRuler ? "The ruler dims everything but one line. Tap to hide it." : "Tap for a ruler that dims everything but the line you are reading."}
          onClick={() => void save({ readingRuler: !readingRuler }, readingRuler ? "Ruler off." : "Ruler on. Move your finger to move it.")}
        >
          <span aria-hidden="true">📏</span> Ruler: {readingRuler ? "On" : "Off"}
        </button>
      )}
      {error && <span className="read-aloud-error" role="alert">{error}</span>}
    </span>
  );
}
