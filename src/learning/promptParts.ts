/**
 * Splits a question prompt such as
 *   "Read: Fish live in water and use fins to swim. What do fish use to swim?"
 * into the text the child reads first (the statement) and the question they
 * answer, so the two can be shown apart and the question can stand out.
 *
 * A prompt with no statement before its question, or with no question at the
 * end (a fill-in-the-blank sentence or a direction), comes back whole as the
 * question, with no statement.
 */
export interface PromptParts {
  /** A label the prompt opened with, such as "Read", without its colon. */
  readonly label?: string;
  /** What the child reads or hears before the question. */
  readonly statement?: string;
  /** The question itself, or the whole prompt when it cannot be split. */
  readonly question: string;
}

const LEADING_LABEL = /^(Read|Listen|Look)\s*:\s+/;

export function splitPrompt(text: string): PromptParts {
  const trimmed = text.trim();
  if (!trimmed.endsWith("?")) return { question: trimmed };

  // The question is the last sentence. It starts after the last sentence end
  // (". ", "! ", ": " or a closing quote) that comes before the final "?".
  // A "?" earlier in the text ends a sentence too, so a quoted question in the
  // statement still splits on what follows it.
  const body = trimmed.slice(0, -1);
  const boundary = /[.!?:]["”’)]?\s+(?=[A-Z0-9"“‘(])/g;
  let splitAt = -1;
  for (let match = boundary.exec(body); match; match = boundary.exec(body)) {
    splitAt = match.index + match[0].length;
  }
  if (splitAt <= 0) return { question: trimmed };

  let statement = trimmed.slice(0, splitAt).trim();
  const question = trimmed.slice(splitAt).trim();
  let label: string | undefined;
  const labelMatch = LEADING_LABEL.exec(statement);
  if (labelMatch) {
    label = labelMatch[1];
    statement = statement.slice(labelMatch[0].length).trim();
  }
  if (!statement) return { ...(label ? { label } : {}), question };
  return { ...(label ? { label } : {}), statement, question };
}
