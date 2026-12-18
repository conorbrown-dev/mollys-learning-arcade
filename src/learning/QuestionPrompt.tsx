import type { ReactNode } from "react";
import { splitPrompt } from "./promptParts";
import { ReadAlongText } from "./ReadAlongText";

const LABEL_ICONS: Record<string, string> = { Read: "📖", Listen: "👂", Look: "👀" };

/**
 * Shows a prompt as the text to read first, a clear gap, and then the question
 * in its own highlighted bubble with the replay button beside it.
 *
 * `between` is extra material the child reads before answering, such as a
 * short passage. It sits between the statement and a question, or after a
 * prompt that is only a direction ("Read the sentence yourself.").
 */
export function QuestionPrompt({ text, headingId, speakerLabel, onSpeak, className, between }: {
  text: string;
  headingId?: string;
  speakerLabel: string;
  onSpeak: () => void;
  className?: string;
  between?: ReactNode;
}): JSX.Element {
  const { label, statement, question } = splitPrompt(text);
  const asksQuestion = question.endsWith("?");
  const callout = (
    <div className={`question-callout ${className ?? ""}`.trim()}>
      <span className="question-callout-icon" aria-hidden="true">{asksQuestion ? "?" : "★"}</span>
      <h1 id={headingId}><ReadAlongText text={question} /></h1>
      <button className="speaker-button" type="button" onClick={onSpeak} aria-label={speakerLabel}>
        🔊
      </button>
    </div>
  );

  return (
    <div className="question-block">
      {(statement || label) && (
        <div className="question-statement">
          {label && (
            <span className="statement-label">
              <span aria-hidden="true">{LABEL_ICONS[label] ?? "📖"}</span> {label}
            </span>
          )}
          {statement && <p><ReadAlongText text={statement} /></p>}
        </div>
      )}
      {asksQuestion ? <>{between}{callout}</> : <>{callout}{between}</>}
    </div>
  );
}
