import { Fragment, useMemo, useSyncExternalStore } from "react";
import { alignReadAlong, readAlongSnapshot, readAlongWord, subscribeReadAlong } from "../quiz/readAlong";
import { useReadingSupport } from "../quiz/readingSupport";

/**
 * Text a child reads. With easy reading on, each word lights up while the
 * voice says it. It only lights up when speech really plays, so it follows the
 * Read to me switch: with Read to me off, only a tapped speaker button lights it.
 */
export function ReadAlongText({ text }: { text: string }): JSX.Element {
  const { easyReading } = useReadingSupport();
  const spoken = useSyncExternalStore(subscribeReadAlong, readAlongSnapshot, readAlongSnapshot);
  const parts = useMemo(() => text.split(/(\s+)/).filter(Boolean), [text]);
  // The position of each part among the readable words, or -1 for spaces and emoji.
  const wordPositions = useMemo(() => {
    let position = 0;
    return parts.map((part) => (/^\s+$/.test(part) || !readAlongWord(part) ? -1 : position++));
  }, [parts]);
  const shownWords = useMemo(() => parts.map(readAlongWord).filter((word, index) => word && !/^\s+$/.test(parts[index])), [parts]);
  const spokenWords = spoken?.words;
  const alignment = useMemo(
    () => (easyReading && spokenWords ? alignReadAlong(shownWords, spokenWords) : null),
    // The spoken word list only changes when a new utterance starts.
    [easyReading, shownWords, spokenWords],
  );

  if (!easyReading) return <>{text}</>;
  const speaking = alignment && spoken ? spoken.index : -2;
  return (
    <>
      {parts.map((part, index) => {
        const position = wordPositions[index];
        if (position < 0) return <Fragment key={index}>{part}</Fragment>;
        const isReading = alignment !== null && alignment[position] === speaking;
        return (
          <span key={index} className="read-along-word" data-reading={isReading ? "true" : undefined}>
            {part}
          </span>
        );
      })}
    </>
  );
}
